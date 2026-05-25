# 钉钉报销 Agent — 开发手册

## 项目概述

通过钉钉 OpenAPI v1.0 自动创建「日常报销」审批实例。核心突破：逆向工程出钉钉未公开的 `extValue` 三件套写入协议，彻底解决 810003 字段映射错误。

## 文件清单

| 文件 | 用途 |
|------|------|
| `probe.js` | 拉取审批流表单 schema（字段名、类型、选项） |
| `lookup.js` | 查询用户真实部门 ID 列表 |
| `upload.js` | 上传发票图片到钉钉，获取 media_id |
| `dump.js` | 从历史审批实例中提取 extValue 字段密码本 |
| `submit.js` | 组装 payload 并创建审批实例（主入口） |

## 核心发现

### 钉钉 form_component_values 三件套协议

钉钉 v1.0 创建接口 `POST /v1.0/workflow/processInstances` 的 `formComponentValues` 数组中，每个元素实际接受三个字段：

```json
{
  "name":     "收款账户",
  "value":    "赵磊",
  "extValue": "{\"id\":\"202411181471170272\",\"cardNo\":\"6225...\",\"instName\":\"招商银行\",...}"
}
```

- `name` — 字段的中文 label（不是 props.id）
- `value` — 人类可读的显示值
- `extValue` — JSON 字符串，包含钉钉服务端校验所需的内部 ID 引用

> 钉钉官方文档从未明确说明 extValue 在创建接口可写。这是通过 dump 历史实例详情逆向得出的。

### 各字段类型的 value 格式

| 组件类型 | value 格式 | 示例 |
|----------|-----------|------|
| DDSelectField | options 中的 value 字符串 | `"报销"` |
| DepartmentField | `"[deptId]"` JSON 数组字符串 | `"[909511507]"` |
| MoneyField | 字符串数字 | `"1280"` |
| DDDateField | `yyyy-MM-dd` 字符串 | `"2026-05-15"` |
| TextareaField | 普通字符串 | `"出差报销"` |
| DDAttachment | 钉盘文件 JSON 数组字符串 | `"[{\"spaceId\":\"...\",\"fileId\":\"...\"}]"` |
| RecipientAccountField | 户名字符串 + extValue 完整账户结构 | value=`"赵磊"`, extValue=`"{...}"` |

### 关键避坑

1. **topapi 全面废弃** — `topapi/processinstance/create` 对新应用永远返回 810003，必须用 v1.0 端点
2. **读写不对称** — GET 详情返回的 value 是渲染值（"总裁办"），POST 创建需要存储值（`[909511507]`）
3. **RecipientAccountField 是引用型** — 不接受明文银行信息，必须传预配账户的 `id`（通过 extValue）
4. **DDAttachment 用钉盘** — 需要 `spaceId + fileId`，不是 `media/upload` 的 `mediaId`

## 快速开始

### 前置条件

应用需开通以下权限（在钉钉开放平台 → 应用权限管理）：

- `Workflow.Form.Read` — 读取审批表单 schema
- `Workflow.Instance.Write` — 创建审批实例
- `Contact.User.Read` — 查询用户信息
- `qyapi_get_member` — topapi 用户查询（兜底）

### 1. 探测表单字段

```bash
node probe.js
```

输出审批流的 10 个字段定义（componentName / props.id / label / options）。

### 2. 查询用户部门

```bash
node lookup.js
```

输出 originator 的真实 deptIdList，用于填充「成本部门」字段和顶层 `deptId`。

### 3. 采集字段密码本（首次必做）

先在钉钉 App 内手动提交一笔报销，然后：

```bash
node dump.js
```

输出该实例所有字段的 `value + extValue`。重点提取：
- 「收款账户」的 extValue（含 accountId）
- 「成本部门」的 extValue（含真实 deptId）
- 「发票」的 value（含 spaceId / fileId 结构）

### 4. 自动提交

将 dump 出的真值填入 `submit.js` 的 `mockOCR` 对象，然后：

```bash
node submit.js
```

成功返回 `instanceId` 即表示审批单已创建。

## 配置说明

所有脚本共享以下硬编码配置（位于各文件顶部）：

```javascript
const APP_KEY      = 'dinglboiqkbeslohotff';
const APP_SECRET   = '1aLuajMbFZ6zoW0lh21DgexwqbAS1bVjH0lX4XpM_BIbGizSXnDDU7vRLJo1x8YC';
const PROCESS_CODE = 'PROC-B363E667-B8F4-455C-9BB3-9D59CC633088';
const USER_ID      = '06444507011153525';
```

生产环境应迁移至环境变量。

## 接口端点

| 功能 | 端点 | 方法 | 认证方式 |
|------|------|------|----------|
| 获取 Token | `api.dingtalk.com/v1.0/oauth2/accessToken` | POST | appKey + appSecret in body |
| 表单 Schema | `api.dingtalk.com/v1.0/workflow/forms/schemas/processCodes` | GET | x-acs-dingtalk-access-token header |
| 列实例 ID | `oapi.dingtalk.com/topapi/processinstance/listids` | POST | access_token in query |
| 实例详情 | `api.dingtalk.com/v1.0/workflow/processInstances` | GET | x-acs-dingtalk-access-token header |
| 创建实例 | `api.dingtalk.com/v1.0/workflow/processInstances` | POST | x-acs-dingtalk-access-token header |
| 用户信息 | `oapi.dingtalk.com/topapi/v2/user/get` | POST | access_token in query |
| 文件上传 | `oapi.dingtalk.com/media/upload` | POST | access_token in query |

## 生产化路径

1. **OCR 集成** — 用 OCR 识别发票金额/日期/类型，替换 mockOCR 中的对应字段
2. **文件上传** — 发票图片先上传到钉盘（非 media/upload），拿到 spaceId + fileId
3. **收款账户** — 首次 dump 后缓存 extValue，后续复用（账户不变则 ID 不变）
4. **错误重试** — v1.0 接口偶发超时，建议加 3 次指数退避重试
5. **多用户支持** — 按 userId 维护各自的 deptId / recipientAccount 映射表
