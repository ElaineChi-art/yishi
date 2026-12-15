// 在本機跑「真的 gas/Code.js」：模擬 Apps Script 的 PropertiesService/CacheService/LockService/Utilities/UrlFetchApp/ContentService，
// 讓 Playwright 測試可以把 App 的驗證請求導到這裡，端到端測完整解鎖流程（UrlFetchApp 真的會連到 Gumroad）。
// 用法：node tools/gas_local.mjs [port]   （鑰匙從 ~/Library/Yishi 讀，不會印出）
import fs from 'node:fs'; import http from 'node:http'; import crypto from 'node:crypto'; import vm from 'node:vm'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const H = path.join(os.homedir(), 'Library/Yishi');
const key = fs.readFileSync(path.join(H, 'content-key.b64'), 'utf8').trim();
const kid = crypto.createHmac('sha256', Buffer.from(key, 'base64')).update('yishi-kid').digest('hex').slice(0, 12);
const testLic = fs.readFileSync(path.join(H, 'test-license.txt'), 'utf8').trim();
const props = { CONTENT_KEY: key, KID: kid, TEST_HASHES: crypto.createHash('sha256').update(testLic).digest('hex'), SEASON_END: process.env.SEASON_END || '2027-08-31', MAX_DEVICES: process.env.MAX_DEVICES || '3', GUMROAD_PRODUCT_ID: process.env.GUMROAD_PRODUCT_ID || 'yishi-local-test-product' };
const cache = new Map();
const ctx = {
  console,
  PropertiesService: { getScriptProperties: () => ({ getProperties: () => ({ ...props }), getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: k => { const e = cache.get(k); return e && e.t > Date.now() ? e.v : null; }, put: (k, v, s) => cache.set(k, { v, t: Date.now() + s * 1000 }) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: { DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (alg, s) => [...crypto.createHash(alg).update(String(s), 'utf8').digest()].map(b => (b > 127 ? b - 256 : b)) },
  UrlFetchApp: { fetch(url, o) { const args = ['-s', '-X', 'POST', url]; for (const [k, v] of Object.entries(o.payload || {})) args.push('--data-urlencode', `${k}=${v}`); const t = execFileSync('curl', args, { encoding: 'utf8' }); return { getContentText: () => t, getResponseCode: () => 200 }; } },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) }
};
vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../gas/Code.js', import.meta.url), 'utf8'), ctx);
const port = +process.argv[2] || 8977;
http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    if (req.method !== 'POST') { res.writeHead(200, cors); res.end(ctx.doGet().t); return; }
    const out = ctx.doPost({ postData: { contents: b } }).t;
    const j = JSON.parse(out); console.log('[gas-local]', JSON.parse(b || '{}').a, j.ok ? 'ok' : j.err);
    res.writeHead(200, cors); res.end(out);
  });
}).listen(port, () => console.log('gas-local on', port));
