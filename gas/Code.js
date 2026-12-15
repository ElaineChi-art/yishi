// 一試通 序號驗證服務（Google Apps Script 網頁應用程式，只收 POST）
// 流程：App 送 {a:'verify', key:序號, dev:裝置代號} → 這裡向 Gumroad 驗證 → 通過才把「題庫解密鑰匙」交給 App。
// 機密全部放在「指令碼屬性」(Script Properties)，程式碼裡沒有任何鑰匙：
//   CONTENT_KEY        題庫解密鑰匙（base64，build 時產生，存在 ~/Library/Yishi/content-key.b64）
//   KID                鑰匙指紋（App 用來判斷鑰匙是否換過）
//   GUMROAD_PRODUCT_ID Gumroad 商品 ID（TODO：開好 Gumroad 商品後填入）
//   TEST_HASHES        測試序號的 SHA-256（逗號分隔；測試序號不經 Gumroad）
//   SEASON_END         本考季到期日（YYYY-MM-DD）
//   MAX_DEVICES        每組序號可綁定的裝置數（預設 3）
const ADMIN_HASH = 'faf42c7a62bae5f6174a2e127240f3f114eb1d9afe7af87441dee8417e6903ea'; // 管理密語的 SHA-256（密語本身只在 ~/Library/Yishi/admin-secret.txt）
const SETTABLE = ['CONTENT_KEY', 'KID', 'GUMROAD_PRODUCT_ID', 'TEST_HASHES', 'SEASON_END', 'MAX_DEVICES'];

function P_() { return PropertiesService.getScriptProperties(); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function doGet() { return out_({ ok: false, err: '只接受 POST' }); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out_({ ok: false, err: '格式錯誤' }); }
  try { return out_(handle_(p)); } catch (err) { console.error(err); return out_({ ok: false, err: '伺服器暫時無法驗證，請稍後再試' }); }
}

function limited_(id, max, sec) { // 簡單限流：同一裝置 sec 秒內最多 max 次
  const c = CacheService.getScriptCache(), k = 'rl:' + sha_(id).slice(0, 24), n = +(c.get(k) || 0);
  if (n >= max) return true; c.put(k, String(n + 1), sec); return false;
}

function handle_(p) {
  if (p.a === 'verify') return verify_(p);
  if (p.a === 'admin') return admin_(p);
  return { ok: false, err: '未知動作' };
}

function verify_(p) {
  const key = String(p.key || '').trim(), dev = String(p.dev || '').slice(0, 64);
  if (!/^[A-Za-z0-9-]{8,64}$/.test(key) || !/^[A-Za-z0-9-]{8,64}$/.test(dev)) return { ok: false, err: '序號格式不正確' };
  if (limited_(dev, 10, 600) || limited_('all', 600, 600)) return { ok: false, err: '嘗試次數過多，請 10 分鐘後再試' };
  const pr = P_().getProperties(), h = sha_(key);
  const season = pr.SEASON_END || '';
  if (season && new Date() > new Date(season + 'T23:59:59+08:00')) return { ok: false, err: '本考季授權已到期', code: 'expired' };
  let test = false;
  if ((pr.TEST_HASHES || '').split(',').map(s => s.trim()).filter(Boolean).indexOf(h) >= 0) test = true;
  else {
    if (!pr.GUMROAD_PRODUCT_ID) return { ok: false, err: '尚未開放購買' };
    const r = UrlFetchApp.fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'post', muteHttpExceptions: true,
      payload: { product_id: pr.GUMROAD_PRODUCT_ID, license_key: key, increment_uses_count: 'false' }
    });
    let j = {}; try { j = JSON.parse(r.getContentText()); } catch (x) {}
    if (!j.success || !j.purchase) return { ok: false, err: '查無此序號，請確認是否輸入正確', code: 'invalid' };
    const pu = j.purchase;
    if (pu.refunded || pu.chargebacked || pu.disputed) return { ok: false, err: '此序號已退款或失效', code: 'revoked' };
  }
  // 裝置綁定
  const max = +(pr.MAX_DEVICES || 3), dk = 'd:' + h.slice(0, 40);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const devs = JSON.parse(P_().getProperty(dk) || '[]');
    if (devs.indexOf(dev) < 0) {
      if (devs.length >= max) return { ok: false, err: '這組序號已在 ' + max + ' 台裝置使用，請透過 Gumroad 收據聯絡賣家解除舊裝置', code: 'devices' };
      devs.push(dev); P_().setProperty(dk, JSON.stringify(devs));
    }
  } finally { lock.releaseLock(); }
  return { ok: true, k: pr.CONTENT_KEY, kid: pr.KID || '', exp: season, test: test };
}

function admin_(p) {
  if (!p.secret || sha_(p.secret) !== ADMIN_HASH) return { ok: false, err: '未授權' };
  if (p.op === 'set' && SETTABLE.indexOf(p.name) >= 0) { P_().setProperty(p.name, String(p.value || '')); return { ok: true }; }
  if (p.op === 'names') return { ok: true, names: Object.keys(P_().getProperties()).filter(k => !/^d:/.test(k)), devs: Object.keys(P_().getProperties()).filter(k => /^d:/.test(k)).length };
  if (p.op === 'resetdev' && /^[0-9a-f]{64}$/.test(p.hash || '')) { P_().deleteProperty('d:' + p.hash.slice(0, 40)); return { ok: true }; }
  return { ok: false, err: '未知管理動作' };
}

// 第一次部署後：在 Apps Script 編輯器選這個函式按「執行」→ 允許（讓本服務可以連到 Gumroad 驗證序號）
function authorize() { return UrlFetchApp.fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'post', muteHttpExceptions: true, payload: { product_id: 'x', license_key: 'x' } }).getResponseCode(); }
