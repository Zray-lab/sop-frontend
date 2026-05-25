// 钉钉报销 Agent — 字段探针
// 用途：拉取指定审批流的表单字段，解决 810003 字段映射错误
import axios from 'axios';

const APP_KEY      = 'dinglboiqkbeslohotff';
const APP_SECRET   = '1aLuajMbFZ6zoW0lh21DgexwqbAS1bVjH0lX4XpM_BIbGizSXnDDU7vRLJo1x8YC';
const PROCESS_CODE = 'PROC-B363E667-B8F4-455C-9BB3-9D59CC633088';

const TOKEN_URL = 'https://api.dingtalk.com/v1.0/oauth2/accessToken';
// 旧版 topapi：POST + access_token in query
const FORM_URL_LEGACY = 'https://oapi.dingtalk.com/topapi/process/schema/get';
// 新版 v1.0：GET + processCode in query，token 走 header
const FORM_URL_V1 = 'https://api.dingtalk.com/v1.0/workflow/forms/schemas/processCodes';

const getAccessToken = async () => {
  const res = await axios.post(TOKEN_URL, {
    appKey:    APP_KEY,
    appSecret: APP_SECRET,
  }, { timeout: 10000 });
  if (!res.data?.accessToken) {
    throw new Error('未拿到 accessToken：' + JSON.stringify(res.data));
  }
  return res.data.accessToken;
};

const fetchFormSchema = async (accessToken) => {
  // 优先试旧版 topapi/process/schema/get
  try {
    console.log('   ▸ 尝试 topapi/process/schema/get ...');
    const res = await axios.post(
      FORM_URL_LEGACY,
      { process_code: PROCESS_CODE },
      { params: { access_token: accessToken }, timeout: 15000 }
    );
    if (res.data && (!res.data.errcode || res.data.errcode === 0)) {
      return { source: 'topapi/schema/get', data: res.data };
    }
    console.log('   ✗ topapi 失败:', res.data.errcode, res.data.errmsg);
  } catch (e) {
    console.log('   ✗ topapi 异常:', e.response?.data || e.message);
  }

  // 兜底：新版 v1.0 REST API（token 走 header）
  console.log('   ▸ 尝试 v1.0/workflow/forms/schemas/processCodes ...');
  const res = await axios.get(FORM_URL_V1, {
    params:  { processCode: PROCESS_CODE },
    headers: { 'x-acs-dingtalk-access-token': accessToken },
    timeout: 15000,
  });
  return { source: 'v1.0/workflow/forms/schemas/processCodes', data: res.data };
};

const main = async () => {
  console.log('🔑 正在换取 accessToken...');
  const token = await getAccessToken();
  console.log('✅ accessToken:', token.substring(0, 12) + '...(已隐藏)');

  console.log(`\n📋 正在拉取审批流字段，process_code=${PROCESS_CODE}`);
  const { source, data } = await fetchFormSchema(token);
  console.log(`   ✅ 成功端点：${source}`);

  if (data.errcode && data.errcode !== 0) {
    console.error(`❌ 钉钉接口报错 errcode=${data.errcode}, errmsg=${data.errmsg}`);
    console.error('原始响应:', JSON.stringify(data, null, 2));
    process.exit(1);
  }

  // 多版本结构兜底：
  //   旧版 topapi：result.process.form_component_list[]，元素有 component_type / props.label
  //   新版 v1.0：result.schemaContent.items[]，元素有 componentName / props.{id,label}
  let fields = data?.result?.process?.form_component_list
    || data?.process?.form_component_list
    || [];
  if (!fields.length && Array.isArray(data?.result?.schemaContent?.items)) {
    fields = data.result.schemaContent.items.map(it => ({
      component_type: it.componentName,
      props: it.props || {},
    }));
  }

  if (!fields.length) {
    console.warn('⚠️ form_component_list 为空，原始响应如下：');
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  console.log(`\n🎯 共解析到 ${fields.length} 个字段：\n`);
  console.log('─'.repeat(96));
  console.log([
    '#'.padEnd(3),
    'component'.padEnd(22),
    'props.id (提交用)'.padEnd(38),
    'label (UI 名)',
  ].join(' │ '));
  console.log('─'.repeat(96));
  fields.forEach((f, i) => {
    const props = f.props || {};
    const id    = props.id || '(无 id)';
    const name  = props.label || props.name || '(未命名)';
    const type  = f.component_type || '(未知)';
    const req   = props.required ? ' ✔' : '';
    console.log([
      String(i + 1).padEnd(3),
      String(type).padEnd(22),
      String(id).padEnd(38),
      name + req,
    ].join(' │ '));
  });
  console.log('─'.repeat(96));

  console.log('\n📦 完整字段定义 (含 options / required / placeholder):');
  console.log(JSON.stringify(fields, null, 2));
};

main().catch(err => {
  console.error('💥 脚本异常:', err.response?.data || err.message);
  process.exit(1);
});
