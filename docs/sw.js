/* 一試通 離線快取：App 外殼先用快取、背景更新；題庫檔（帶 ?v= 版本）下載一次就永久快取；meta.json 網路優先 */
const SHELL = 'yishi-shell-v3', DATA = 'yishi-data-v2', FONT = 'yishi-font-v1';
const FILES = ['./', 'index.html', 'app.js', 'config.js', 'manifest.json', 'icon180.png', 'icon192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== DATA && k !== FONT).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {   // 手寫字型：下載一次就離線可用
    e.respondWith(caches.open(FONT).then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }));
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/data/meta.json')) {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(DATA).then(x => x.put('meta', c)); return r; }).catch(() => caches.open(DATA).then(x => x.match('meta'))));
    return;
  }
  if (u.pathname.includes('/data/') && u.searchParams.has('v')) {
    e.respondWith(caches.open(DATA).then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) { c.put(e.request, r.clone()); trim(c, u); } return r; }));
    return;
  }
  e.respondWith(caches.open(SHELL).then(async c => { const hit = await c.match(e.request, { ignoreSearch: true }); const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit); return hit || net; }));
});
// 題庫換版本時刪掉舊版本的同名檔
async function trim(c, u) { const ks = await c.keys(); for (const k of ks) { const x = new URL(k.url); if (x.pathname === u.pathname && x.searchParams.get('v') !== u.searchParams.get('v')) c.delete(k); } }
