import { DWClient, EventAck, TOPIC_ROBOT } from 'dingtalk-stream';
import axios from 'axios';

// ── 配置 ────────────────────────────────────────────────────────────────────
const APP_KEY            = 'dinglboiqkbeslohotff';
const APP_SECRET         = '1aLuajMbFZ6zoW0lh21DgexwqbAS1bVjH0lX4XpM_BIbGizSXnDDU7vRLJo1x8YC';
const PROCESS_CODE       = 'PROC-B363E667-B8F4-455C-9BB3-9D59CC633088';
const ORIGINATOR_USER_ID = '06444507011153525';
const DEPT_ID            = 909511507;

const TOKEN_URL  = 'https://api.dingtalk.com/v1.0/oauth2/accessToken';
const CREATE_URL = 'https://api.dingtalk.com/v1.0/workflow/processInstances';

// ── 固定收款账户（来自已验证的 submit.js） ───────────────────────────────────
const RECIPIENT = {
  id:             '202411181471170272',
  name:           '赵磊',
  cardNo:         '6225881000599174',
  identityType:   'PERSONAL_BANK_CARD',
  source:         'receiptorAccount',
  instCode:       'CMB',
  instName:       '招商银行',
  instBranchName: '招商银行股份有限公司北京万寿路支行',
  instProvince:   '北京市',
  instCity:       '北京市',
};

// ── Token 缓存 ───────────────────────────────────────────────────────────────
let cachedToken = null;
let tokenExpireAt = 0;

const getAccessToken = async () => {
  if (cachedToken && Date.now() < tokenExpireAt) return cachedToken;
  const res = await axios.post(TOKEN_URL, { appKey: APP_KEY, appSecret: APP_SECRET }, { timeout: 10000 });
  if (!res.data?.accessToken) throw new Error('未拿到 accessToken: ' + JSON.stringify(res.data));
  cachedToken = res.data.accessToken;
  tokenExpireAt = Date.now() + (res.data.expireIn - 60) * 1000;
  return cachedToken;
};

// ── 构造 form_component_values（携带 extValue 的完整 payload） ────────────────
const buildFormValues = ({ amount, mediaId, fileName, fileSize }) => [
  { name: '支付主体',       value: '杭州智澜开阔科技有限公司' },
  { name: '成本部门',       value: JSON.stringify([DEPT_ID]) },
  { name: '报销金额（元）', value: String(amount) },
  { name: '费用类型',       value: '报销' },
  { name: '费用说明',       value: '发票自动报销' },
  {
    name:  '发票',
    value: JSON.stringify([{
      spaceId:  '23126845826',
      fileName: fileName,
      fileSize: fileSize ?? 0,
      fileType: /\.pdf$/i.test(fileName) ? 'pdf' : 'image',
      fileId:   mediaId,
    }]),
  },
  {
    name:     '收款账户',
    value:    RECIPIENT.name,
    extValue: JSON.stringify(RECIPIENT),
  },
];

// ── 创建审批单 ───────────────────────────────────────────────────────────────
const createApproval = async ({ amount, mediaId, fileName, fileSize }) => {
  const token = await getAccessToken();
  const payload = {
    originatorUserId:    ORIGINATOR_USER_ID,
    processCode:         PROCESS_CODE,
    deptId:              DEPT_ID,
    formComponentValues: buildFormValues({ amount, mediaId, fileName, fileSize }),
  };
  const res = await axios.post(CREATE_URL, payload, {
    headers: { 'x-acs-dingtalk-access-token': token },
    timeout: 15000,
  });
  return res.data;
};

// ── 回复群消息 ───────────────────────────────────────────────────────────────
const replyGroup = async (webhookUrl, text) => {
  await axios.post(webhookUrl, {
    msgtype: 'text',
    text: { content: text },
  }, { timeout: 10000 });
};

// ── 从消息中提取发票附件信息 ──────────────────────────────────────────────────
const extractInvoiceFile = (message) => {
  const { msgtype, content } = message;

  if (msgtype === 'picture') {
    return {
      mediaId:  content.downloadCode || content.mediaId,
      fileName: 'invoice.jpg',
      fileSize: 0,
    };
  }

  if (msgtype === 'file') {
    const name = content.fileName ?? '';
    if (/\.(pdf|jpg|jpeg|png)$/i.test(name)) {
      return {
        mediaId:  content.downloadCode || content.mediaId,
        fileName: name,
        fileSize: content.fileSize ?? 0,
      };
    }
  }

  return null;
};

// ── Mock OCR（后续替换为真实调用） ───────────────────────────────────────────
const mockOcr = (_mediaId) => ({ amount: 1280 });

// ── 处理单条机器人消息 ────────────────────────────────────────────────────────
const handleRobotMessage = async (message, webhookUrl) => {
  const file = extractInvoiceFile(message);
  if (!file) return;

  console.log(`📎 收到发票文件: ${file.fileName} (mediaId: ${file.mediaId})`);
  await replyGroup(webhookUrl, '⏳ 收到发票，正在生成报销单...');

  const { amount } = mockOcr(file.mediaId);
  console.log(`💰 Mock OCR 金额: ${amount} 元`);

  const result = await createApproval({ amount, ...file });
  const instanceId =
    result.instanceId ||
    result.process_instance_id ||
    result.result?.instanceId;

  if (instanceId) {
    console.log(`🎉 审批单创建成功，instanceId: ${instanceId}`);
    await replyGroup(webhookUrl, `✅ 报销审批单已自动创建！请在钉钉审批中确认并提交。单号：${instanceId}`);
  } else {
    console.error('❌ 创建审批单失败:', JSON.stringify(result));
    await replyGroup(webhookUrl, `❌ 报销单创建失败，请手动处理。错误：${result.errmsg || JSON.stringify(result)}`);
  }
};

// ── 启动 dingtalk-stream ─────────────────────────────────────────────────────
const client = new DWClient({
  clientId:     APP_KEY,
  clientSecret: APP_SECRET,
});

client.registerCallbackListener(TOPIC_ROBOT, async (message) => {
  const data    = typeof message.data === 'string' ? JSON.parse(message.data) : message.data;
  const webhook = message.headers?.['webhookUrl'] || data?.sessionWebhook;

  console.log(`📨 收到机器人消息，类型: ${data?.msgtype}`);

  try {
    await handleRobotMessage(data, webhook);
  } catch (err) {
    console.error('💥 处理消息异常:', err.response?.data || err.message);
    if (webhook) {
      await replyGroup(webhook, '❌ 系统异常，请联系管理员。').catch(() => {});
    }
  }
});

client.connect().catch(console.error);
console.log('🚀 钉钉报销 Agent 已启动，监听中...');
