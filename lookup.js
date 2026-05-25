// 钉钉报销 Agent — 查询用户真实部门 ID
// 解决 submit.js 里 deptId=1 占位导致 processInstanceStartFailed
import axios from 'axios';

const APP_KEY    = 'dinglboiqkbeslohotff';
const APP_SECRET = '1aLuajMbFZ6zoW0lh21DgexwqbAS1bVjH0lX4XpM_BIbGizSXnDDU7vRLJo1x8YC';
const USER_ID    = '06444507011153525';

const TOKEN_URL = 'https://api.dingtalk.com/v1.0/oauth2/accessToken';
// v1.0 联系人 API（与 probe.js 走通的同一架构）
const USER_URL_V1 = (uid) => `https://api.dingtalk.com/v1.0/contact/users/${uid}`;
// topapi 兜底：v2/user/get
const USER_URL_LEGACY = 'https://oapi.dingtalk.com/topapi/v2/user/get';

const getAccessToken = async () => {
  const res = await axios.post(TOKEN_URL, { appKey: APP_KEY, appSecret: APP_SECRET }, { timeout: 10000 });
  if (!res.data?.accessToken) throw new Error('未拿到 accessToken：' + JSON.stringify(res.data));
  return res.data.accessToken;
};

const fetchUser = async (accessToken) => {
  // 先试 v1.0
  try {
    console.log('   ▸ 尝试 v1.0/contact/users/{userid} ...');
    const res = await axios.get(USER_URL_V1(USER_ID), {
      headers: { 'x-acs-dingtalk-access-token': accessToken },
      timeout: 12000,
    });
    return { source: 'v1.0/contact/users', data: res.data };
  } catch (e) {
    console.log('   ✗ v1.0 失败:', e.response?.data || e.message);
  }
  // 兜底：topapi/v2/user/get
  console.log('   ▸ 尝试 topapi/v2/user/get ...');
  const res = await axios.post(
    USER_URL_LEGACY,
    { userid: USER_ID },
    { params: { access_token: accessToken }, timeout: 12000 }
  );
  return { source: 'topapi/v2/user/get', data: res.data };
};

const main = async () => {
  console.log('🔑 正在换取 accessToken...');
  const token = await getAccessToken();
  console.log('✅ accessToken:', token.substring(0, 12) + '...(已隐藏)');

  console.log(`\n👤 正在查询用户 ${USER_ID} 的部门信息...`);
  const { source, data } = await fetchUser(token);
  console.log(`   ✅ 成功端点：${source}`);

  if (data.errcode && data.errcode !== 0) {
    console.error(`❌ 钉钉接口报错 errcode=${data.errcode}, errmsg=${data.errmsg}`);
    process.exit(1);
  }

  // 多版本字段兜底：v1.0 用 deptIdList，topapi 用 dept_id_list
  const result = data.result || data; // topapi 直接展开
  const deptIdList = result.deptIdList || result.dept_id_list || data.result?.dept_id_list || [];
  const userName   = result.name || data.result?.name || '(未知)';
  const userid     = result.userid || result.unionId || USER_ID;

  console.log('\n👤 用户信息:');
  console.log(`   姓名:    ${userName}`);
  console.log(`   userid:  ${userid}`);
  console.log(`   部门 ID 列表 (deptIdList): ${JSON.stringify(deptIdList)}`);
  if (deptIdList.length === 0) {
    console.warn('   ⚠️ 部门 ID 列表为空');
  } else {
    console.log(`\n🎯 推荐用作 submit.js 的 dept_id: ${deptIdList[0]}`);
  }

  console.log('\n📦 完整响应 (用于排查):');
  console.log(JSON.stringify(data, null, 2));
};

main().catch(err => {
  console.error('💥 脚本异常:', err.response?.data || err.message);
  process.exit(1);
});
