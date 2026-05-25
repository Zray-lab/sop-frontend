// 钉钉报销 Agent — 历史实例万能钥匙挖掘机
// 1) 列出该用户最近提交的实例 ID
// 2) 取详情，提炼「收款账户」字段的 raw value（内部 ID 引用）
// 3) 把全部 form_component_values 当作字段密码本输出
import axios from 'axios';

const APP_KEY      = 'dinglboiqkbeslohotff';
const APP_SECRET   = '1aLuajMbFZ6zoW0lh21DgexwqbAS1bVjH0lX4XpM_BIbGizSXnDDU7vRLJo1x8YC';
const PROCESS_CODE = 'PROC-B363E667-B8F4-455C-9BB3-9D59CC633088';
const USER_ID      = '06444507011153525';

const TOKEN_URL    = 'https://api.dingtalk.com/v1.0/oauth2/accessToken';
// v1.0 列实例 ID
const LIST_IDS_V1  = 'https://api.dingtalk.com/v1.0/workflow/processes/instanceIds/query';
// v1.0 取实例详情
const GET_INST_V1  = 'https://api.dingtalk.com/v1.0/workflow/processInstances';
// topapi 兜底
const LIST_IDS_LEGACY = 'https://oapi.dingtalk.com/topapi/processinstance/listids';
const GET_INST_LEGACY = 'https://oapi.dingtalk.com/topapi/processinstance/get';

const getAccessToken = async () => {
  const res = await axios.post(TOKEN_URL, { appKey: APP_KEY, appSecret: APP_SECRET }, { timeout: 10000 });
  if (!res.data?.accessToken) throw new Error('未拿到 accessToken：' + JSON.stringify(res.data));
  return res.data.accessToken;
};

const listInstanceIds = async (token) => {
  // 时间窗：往前 30 天到现在
  const endTimeMs   = Date.now();
  const startTimeMs = endTimeMs - 30 * 24 * 60 * 60 * 1000;
  // 钉钉文档：startTime/endTime 用 ISO 字符串或毫秒；v1.0 通常接受 ISO
  const startISO = new Date(startTimeMs).toISOString();
  const endISO   = new Date(endTimeMs).toISOString();

  // 试 v1.0
  try {
    console.log('   ▸ 尝试 v1.0/workflow/processes/instanceIds/query ...');
    const res = await axios.post(LIST_IDS_V1, {
      processCode: PROCESS_CODE,
      startTime:   startTimeMs,
      endTime:     endTimeMs,
      userIds:     [USER_ID],
      maxResults:  20,
    }, {
      headers: { 'x-acs-dingtalk-access-token': token },
      timeout: 15000,
    });
    return { source: 'v1.0', data: res.data };
  } catch (e) {
    console.log('   ✗ v1.0 失败:', e.response?.data || e.message);
  }

  // 兜底 topapi
  console.log('   ▸ 尝试 topapi/processinstance/listids ...');
  const res = await axios.post(LIST_IDS_LEGACY, {
    process_code: PROCESS_CODE,
    start_time:   startTimeMs,
    end_time:     endTimeMs,
    userid_list:  USER_ID,
    size:         20,
    cursor:       0,
  }, { params: { access_token: token }, timeout: 15000 });
  return { source: 'topapi', data: res.data };
};

const getInstance = async (token, instanceId) => {
  // 试 v1.0
  try {
    console.log('   ▸ 尝试 v1.0/workflow/processInstances ...');
    const res = await axios.get(GET_INST_V1, {
      params:  { processInstanceId: instanceId },
      headers: { 'x-acs-dingtalk-access-token': token },
      timeout: 15000,
    });
    return { source: 'v1.0', data: res.data };
  } catch (e) {
    console.log('   ✗ v1.0 失败:', e.response?.data || e.message);
  }
  // 兜底 topapi
  console.log('   ▸ 尝试 topapi/processinstance/get ...');
  const res = await axios.post(
    GET_INST_LEGACY,
    { process_instance_id: instanceId },
    { params: { access_token: token }, timeout: 15000 }
  );
  return { source: 'topapi', data: res.data };
};

const main = async () => {
  console.log('🔑 正在换取 accessToken...');
  const token = await getAccessToken();
  console.log('✅ accessToken:', token.substring(0, 12) + '...(已隐藏)');

  console.log(`\n📋 [Step 1] 拉取用户 ${USER_ID} 在 process ${PROCESS_CODE} 下最近 30 天的实例 ...`);
  const list = await listInstanceIds(token);
  console.log(`   ✅ 端点：${list.source}`);

  const ids = list.data?.result?.list
    || list.data?.result?.processInstanceIds
    || list.data?.result?.instanceIds
    || list.data?.result
    || list.data?.process_instance_list
    || list.data?.process_instance_ids
    || [];
  const idsArr = Array.isArray(ids) ? ids : (typeof ids === 'string' ? ids.split(',').filter(Boolean) : []);
  console.log(`   📦 拿到 ${idsArr.length} 条实例 ID`);
  if (idsArr.length === 0) {
    console.warn('   ⚠️ 列表为空，原始响应：');
    console.log(JSON.stringify(list.data, null, 2));
    process.exit(1);
  }
  // 取最新一条（钉钉默认按时间倒序）
  const latestId = typeof idsArr[0] === 'string' ? idsArr[0] : (idsArr[0].id || idsArr[0]);
  console.log(`   🎯 最新 instanceId: ${latestId}`);

  console.log(`\n📋 [Step 2] 拉取实例详情 ...`);
  const inst = await getInstance(token, latestId);
  console.log(`   ✅ 端点：${inst.source}`);

  // 多版本结构兜底
  const detail = inst.data?.result?.processInstance
    || inst.data?.result
    || inst.data?.process_instance
    || inst.data;

  const fcv = detail?.formComponentValues || detail?.form_component_values || [];
  console.log(`\n🔍 [Step 3] 解析 form_component_values（共 ${fcv.length} 项）`);
  console.log('─'.repeat(96));
  fcv.forEach((c, i) => {
    const name  = c.name || c.componentName || '';
    const value = c.value;
    console.log(`#${i+1}  [${name}]`);
    console.log(`     value: ${typeof value === 'string' ? value : JSON.stringify(value)}`);
  });
  console.log('─'.repeat(96));

  const recipientRaw = fcv.find(c => (c.name || '') === '收款账户')?.value;
  if (!recipientRaw) {
    console.error('\n💥 未在历史实例中找到「收款账户」字段，原始详情：');
    console.log(JSON.stringify(inst.data, null, 2));
    process.exit(1);
  }

  console.log('\n🔑 [万能钥匙] 「收款账户」raw value：');
  console.log(recipientRaw);

  // 同步把所有字段密码本写出，供后续灌入 submit.js
  const passbook = Object.fromEntries(fcv.map(c => [c.name || c.componentName, c.value]));
  console.log('\n📒 [字段密码本] 完整 name → value：');
  console.log(JSON.stringify(passbook, null, 2));

  // 深挖完整 detail JSON — 看「收款账户」是否在更深层有 accountId 引用
  console.log('\n🔬 [完整实例 detail 原始 JSON]');
  console.log(JSON.stringify(inst.data, null, 2));
};

main().catch(err => {
  console.error('💥 脚本异常:', err.response?.data || err.message);
  process.exit(1);
});
