// 钉钉报销 Agent — 创建审批单（Mock 数据，消灭 810003）
// 严格按 probe.js 拿到的真实 schema 组装 payload：
//   - form_component_values[].name 用字段的 label（中文标题），不是 props.id
//   - DDSelectField 的 value 用 options 里的 value 字段，不是 key
//   - MoneyField 的 value 是字符串数字
//   - DepartmentField / DDAttachment / RecipientAccountField 的 value 是 JSON.stringify 后的字符串
import axios from 'axios';

const APP_KEY      = 'dinglboiqkbeslohotff';
const APP_SECRET   = '1aLuajMbFZ6zoW0lh21DgexwqbAS1bVjH0lX4XpM_BIbGizSXnDDU7vRLJo1x8YC';
const PROCESS_CODE = 'PROC-B363E667-B8F4-455C-9BB3-9D59CC633088';
const ORIGINATOR_USER_ID = '06444507011153525';
const DEPT_ID = 909511507;  // 顶层发起部门：「总裁办」真实 ID（extValue 解出）

const TOKEN_URL         = 'https://api.dingtalk.com/v1.0/oauth2/accessToken';
const CREATE_URL_LEGACY = 'https://oapi.dingtalk.com/topapi/processinstance/create';
const CREATE_URL_V1     = 'https://api.dingtalk.com/v1.0/workflow/processInstances';

// ── Mock OCR 数据（从 dump.js 的 extValue 反推真实存储格式） ────
const mockOCR = {
  payerCompany:   '杭州智澜开阔科技有限公司',
  costDeptId:     909511507,                          // 「总裁办」真实 deptId（extValue 解出）
  amount:         1280,
  expenseType:    '报销',
  memo:           '测试差旅报销 — 杭州出差 5/13~5/15，含住宿与餐饮各 1 张',
  invoices: [{
    spaceId:  '23126845826',
    fileName: 'dzfp_26332000002939346601_杭州智澜开阔科技有限公司_20260410170712.pdf.pdf',
    fileSize: 148629,
    fileType: 'pdf',
    fileId:   '221482898613',
  }],
  // 收款账户：传完整 extValue 结构（含 accountId、cardNo、银行等）
  recipient: {
    id:              '202411181471170272',
    name:            '赵磊',
    cardNo:          '6225881000599174',
    identityType:    'PERSONAL_BANK_CARD',
    source:          'receiptorAccount',
    instCode:        'CMB',
    instName:        '招商银行',
    instBranchName:  '招商银行股份有限公司北京万寿路支行',
    instProvince:    '北京市',
    instCity:        '北京市',
  },
};

const getAccessToken = async () => {
  const res = await axios.post(TOKEN_URL, { appKey: APP_KEY, appSecret: APP_SECRET }, { timeout: 10000 });
  if (!res.data?.accessToken) throw new Error('未拿到 accessToken：' + JSON.stringify(res.data));
  return res.data.accessToken;
};

// ── 调试开关 ────────────────────────────────────
// MINIMAL = true：只发简单类型字段（DDSelect / Money / Date / Textarea），
//                 跳过 DepartmentField / DDAttachment / RecipientAccountField 这三种特殊组件，
//                 用来二分定位 810003 到底是哪个字段触发的。
const MINIMAL = false;

// 按 probe.js 拿到的真实 schema，把 Mock 映射成 form_component_values
const buildFormValues = (ocr) => {
  const all = [
    { name: '支付主体',       value: ocr.payerCompany,                                              tag: 'select'     },
    { name: '成本部门',       value: JSON.stringify([ocr.costDeptId]),                              tag: 'dept'       },
    { name: '报销金额（元）', value: String(ocr.amount),                                            tag: 'money'      },
    ...(ocr.expenseDate ? [{ name: '费用发生日期', value: ocr.expenseDate, tag: 'date' }] : []),
    { name: '费用类型',       value: ocr.expenseType,                                               tag: 'select'     },
    { name: '费用说明',       value: ocr.memo,                                                      tag: 'text'       },
    { name: '发票',           value: JSON.stringify(ocr.invoices),                                  tag: 'attachment' },
    // 收款账户：value=户名（显示值）+ extValue=完整账户 JSON（真实存储）
    {
      name:     '收款账户',
      value:    ocr.recipient.name,
      extValue: JSON.stringify(ocr.recipient),
      tag:      'account',
    },
  ];

  if (MINIMAL) {
    // 二分模式：只发一个 Textarea，name 用中文 label
    return [{ name: '费用说明', value: ocr.memo }];
  }
  // 完整模式：保留全部 8 个 form 字段
  return all.map(({ tag, ...rest }) => rest);
};

// 新版 v1.0：x-acs-dingtalk-access-token in header, camelCase 字段
const createApprovalV1 = async (accessToken, payload) => {
  const v1Payload = {
    originatorUserId:    payload.originator_user_id,
    processCode:         payload.process_code,
    deptId:              payload.dept_id,
    formComponentValues: payload.form_component_values,
  };
  console.log('\n📤 [v1.0] 转换后的 payload:');
  console.log(JSON.stringify(v1Payload, null, 2));
  const res = await axios.post(CREATE_URL_V1, v1Payload, {
    headers: { 'x-acs-dingtalk-access-token': accessToken },
    timeout: 15000,
  });
  return res.data;
};

const createApproval = async (accessToken, payload) => {
  const res = await axios.post(
    CREATE_URL_LEGACY,
    payload,
    { params: { access_token: accessToken }, timeout: 15000 }
  );
  return res.data;
};

const main = async () => {
  console.log('🔑 正在换取 accessToken...');
  const token = await getAccessToken();
  console.log('✅ accessToken:', token.substring(0, 12) + '...(已隐藏)');

  const formValues = buildFormValues(mockOCR);
  const payload = {
    process_code:         PROCESS_CODE,
    originator_user_id:   ORIGINATOR_USER_ID,
    dept_id:              DEPT_ID,
    form_component_values: formValues,
  };

  console.log('\n📤 最终发送给钉钉的 payload:');
  console.log(JSON.stringify(payload, null, 2));

  console.log('\n📨 [v1.0] 正在调用 workflow/processInstances ...');
  let result;
  let usedEndpoint = 'v1.0';
  try {
    result = await createApprovalV1(token, payload);
  } catch (e) {
    const body = e.response?.data;
    console.warn('   ✗ v1.0 失败:', body || e.message);
    console.log('\n📨 [legacy] 降级尝试 topapi/processinstance/create ...');
    result = await createApproval(token, payload);
    usedEndpoint = 'topapi(legacy)';
  }

  console.log(`\n📬 钉钉返回（端点: ${usedEndpoint}）:`);
  console.log(JSON.stringify(result, null, 2));

  const instanceId = result.process_instance_id || result.instanceId || result.result?.instanceId;
  if ((result.errcode === 0 || !result.errcode) && instanceId) {
    console.log(`\n🎉 SUCCESS — instanceId: ${instanceId}`);
    console.log('   810003 已被消灭！');
  } else if (result.errcode === 810003) {
    console.error(`\n💥 仍然 810003 — 字段映射有偏差`);
    console.error('   errmsg:', result.errmsg);
  } else {
    console.warn(`\n⚠️ 非 810003 报错（其它字段值问题，需逐项调）`);
    console.warn('   errcode:', result.errcode, 'errmsg:', result.errmsg);
  }
};

main().catch(err => {
  console.error('💥 脚本异常:', err.response?.data || err.message);
  process.exit(1);
});
