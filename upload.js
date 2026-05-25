// 钉钉报销 Agent — 上传发票图片
// 拿到 media_id（legacy）或 spaceId+fileId（v1.0），用于填进「发票」DDAttachment 字段
import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const APP_KEY    = 'dinglboiqkbeslohotff';
const APP_SECRET = '1aLuajMbFZ6zoW0lh21DgexwqbAS1bVjH0lX4XpM_BIbGizSXnDDU7vRLJo1x8YC';

const TOKEN_URL  = 'https://api.dingtalk.com/v1.0/oauth2/accessToken';
// 老牌 media/upload，最广泛兼容
const UPLOAD_URL_LEGACY = 'https://oapi.dingtalk.com/media/upload';

const TEST_IMG_PATH = path.join(__dirname, 'test_invoice.png');

// 生成一张最小 1x1 PNG（透明像素），合法 67 字节
const ensureTestImage = () => {
  if (fs.existsSync(TEST_IMG_PATH)) {
    console.log(`📷 复用已有测试图: ${TEST_IMG_PATH}`);
    return;
  }
  const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  fs.writeFileSync(TEST_IMG_PATH, Buffer.from(b64, 'base64'));
  console.log(`📷 已生成测试图: ${TEST_IMG_PATH} (${fs.statSync(TEST_IMG_PATH).size} 字节)`);
};

const getAccessToken = async () => {
  const res = await axios.post(TOKEN_URL, { appKey: APP_KEY, appSecret: APP_SECRET }, { timeout: 10000 });
  if (!res.data?.accessToken) throw new Error('未拿到 accessToken：' + JSON.stringify(res.data));
  return res.data.accessToken;
};

// legacy 上传：multipart/form-data，字段名 media，类型 image
const uploadMediaLegacy = async (accessToken, filePath) => {
  const form = new FormData();
  form.append('media', fs.createReadStream(filePath), {
    filename: path.basename(filePath),
    contentType: 'image/png',
  });
  const res = await axios.post(UPLOAD_URL_LEGACY, form, {
    params:  { access_token: accessToken, type: 'image' },
    headers: form.getHeaders(),
    timeout: 30000,
    maxBodyLength: 50 * 1024 * 1024,
  });
  return res.data;
};

const main = async () => {
  ensureTestImage();

  console.log('\n🔑 正在换取 accessToken...');
  const token = await getAccessToken();
  console.log('✅ accessToken:', token.substring(0, 12) + '...(已隐藏)');

  console.log('\n📤 [legacy] 正在 POST media/upload (type=image) ...');
  let result;
  try {
    result = await uploadMediaLegacy(token, TEST_IMG_PATH);
  } catch (e) {
    console.error('💥 上传请求异常:', e.response?.data || e.message);
    process.exit(1);
  }

  console.log('\n📬 钉钉返回:');
  console.log(JSON.stringify(result, null, 2));

  if (result.errcode === 0 && result.media_id) {
    console.log('\n🎉 SUCCESS — 拿到媒体凭证：');
    console.log(`   media_id:   ${result.media_id}`);
    console.log(`   type:       ${result.type}`);
    console.log(`   created_at: ${result.created_at}`);
    console.log('\n📌 后续在 submit.js 中可以这样填「发票」DDAttachment：');
    console.log(`   [{ "fileName": "test_invoice.png", "fileSize": ${fs.statSync(TEST_IMG_PATH).size}, "fileType": "png", "mediaId": "${result.media_id}" }]`);
  } else if (result.errcode) {
    console.error(`\n💥 钉钉拒绝：errcode=${result.errcode}, errmsg=${result.errmsg}`);
  } else {
    console.warn('\n⚠️ 响应结构不符合预期，请人工核查');
  }
};

main().catch(err => {
  console.error('💥 脚本异常:', err.response?.data || err.message);
  process.exit(1);
});
