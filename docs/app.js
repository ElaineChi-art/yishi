/* 一試通 — 司律一試考古題 App
 * 免費：憲法全科＋其他科每天 10 題（109 年試閱題）
 * 完整版：全部科目（AES-256-GCM 加密，序號驗證通過後才拿到解密鑰匙，鑰匙以「不可匯出」形式存在本機 IndexedDB）
 * 所有作答紀錄只存在這台裝置（localStorage），不上傳。 */
'use strict';
const C = window.YISHI_CONFIG;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem('yi_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('yi_' + k, JSON.stringify(v)); } catch (e) { toast('儲存失敗：這台裝置的瀏覽器儲存空間不足，請清出一些空間後再試'); } },
  del(k) { localStorage.removeItem('yi_' + k); }
};
const ymd = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const DAY = 864e5;
const ICON = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9 15l2 2 4-4"/></svg>',
  subj: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 11.5h5"/></svg>',
  wrong: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M10 12l4 4M14 12l-4 4"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 20V12M10 20V6M15 20v-9M20 20V4"/></svg>',
  me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  x: '<svg viewBox="0 0 14 14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 2l10 10M12 2L2 12"/></svg>',
  lock: '<svg class="lock" viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5A1.5 1.5 0 0 1 13.5 8.5v5A1.5 1.5 0 0 1 12 15H4a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 4 7zm1.5 0h4V5a2 2 0 0 0-4 0z"/></svg>'
};
const SEC_ORDER = ['刑事組', '公法組', '民事組', '商事組'];
const SEC_NAME = { '公法組': '綜合法學（二）公法組', '刑事組': '綜合法學（一）刑事組', '民事組': '綜合法學（三）民事組', '商事組': '綜合法學（四）商事組' };
const SUBJ_COLOR = { con: '#0A5BD3', adm: '#2E7D9A', pil: '#5856D6', pvl: '#7D4CC2', cri: '#C2372D', crp: '#D9672B', eth: '#8E6C3A', civ: '#1F9D55', cvp: '#3C8C6E', cor: '#B58A00', ins: '#C27C0E', neg: '#A0522D', sec: '#8A5A00', enf: '#6B6B70', eng: '#2F6FBF' };

let META, SUB = {}, KEY2S = {};
const QS = {};           // 題目快取 key → 題目
let FREE = null; const PAID = {};
let LIC = { key: null };  // {key:CryptoKey, kid, exp, test, tail, lic}

/* ─────────── 小工具 ─────────── */
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); }
const V = f => `data/${f}?v=${META.ver}`;
async function getJSON(u, opt) { const r = await fetch(u, opt); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
function ring(p, col = 'var(--acc)') { const R = 14, L = 2 * Math.PI * R; return `<svg class="ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="${R}" stroke="rgba(118,118,128,.16)"/>${p > 0 ? `<circle cx="17" cy="17" r="${R}" stroke="${col}" stroke-linecap="round" stroke-dasharray="${Math.max(1, L * Math.min(1, p)).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 17 17)"/>` : ''}</svg>`; }
function seeded(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const yearOf = k => +k.slice(0, 3);
const subjOf = k => SUB[KEY2S[k]];

/* ─────────── 授權與解密 ─────────── */
const IDB = {
  db: null,
  open() { return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('yishi', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
  async get(k) { const db = await this.open(); return new Promise((ok, no) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async set(k, v) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); },
  async del(k) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = ok; t.onerror = () => no(t.error); }); }
};
function devId() { let d = LS.get('dev'); if (!d) { d = 'D' + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9]/g, '').slice(0, 30); LS.set('dev', d); } return d; }
async function decrypt(buf, name, key = LIC.key) {
  const iv = buf.slice(0, 12);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) }, key, buf.slice(12));
  const st = new Blob([pt]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(st).text();
}
async function fetchEnc(name) { const r = await fetch(V(name)); if (!r.ok) throw new Error(name + ' ' + r.status); return r.arrayBuffer(); }
async function callApi(body) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(C.LICENSE_API, { method: 'POST', body: JSON.stringify(body), signal: ctl.signal, redirect: 'follow' });
    return await r.json();
  } finally { clearTimeout(tm); }
}
/** 向驗證服務確認序號 → 取得鑰匙 → 先用 check.enc 驗證鑰匙真的能解 → 存成不可匯出的 CryptoKey */
async function activate(lic) {
  lic = String(lic || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9-]{8,64}$/.test(lic)) return { ok: false, err: '序號格式不正確' };
  let j;
  try { j = await callApi({ a: 'verify', key: lic, dev: devId() }); } catch (e) { return { ok: false, err: '連不到驗證服務，請確認網路後再試' }; }
  if (!j || !j.ok) return { ok: false, err: (j && j.err) || '驗證失敗', code: j && j.code };
  let key;
  try {
    const raw = Uint8Array.from(atob(j.k), c => c.charCodeAt(0));
    key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);   // 不可匯出
    raw.fill(0);
    if (await decrypt(await fetchEnc('check.enc'), 'check.enc', key) !== 'yishi-ok') throw 0;
  } catch (e) { return { ok: false, err: '解鎖資料不符，請更新 App 後再試' }; }
  const rec = { key, kid: j.kid || META.kid, exp: j.exp || C.SEASON_END, test: !!j.test, lic, tail: lic.slice(-4), at: Date.now() };
  await IDB.set('lic', rec); LIC = rec;
  return { ok: true, test: rec.test };
}
async function loadLicense() {
  try {
    const r = await IDB.get('lic'); if (!r || !r.key) return;
    if (r.exp && ymd() > r.exp) { await IDB.del('lic'); toast('本考季授權已到期'); return; }
    LIC = r;
    if (r.kid !== META.kid) { const a = await activate(r.lic); if (!a.ok) { LIC = { key: null }; } return; }   // 題庫更新換鑰匙
    if (navigator.onLine && Date.now() - (r.at || 0) > 14 * DAY) recheck(r);   // 定期確認（退款會失效）
  } catch (e) { console.warn(e); }
}
async function recheck(r) {
  try {
    const j = await callApi({ a: 'verify', key: r.lic, dev: devId() });
    if (j && j.ok) { r.at = Date.now(); r.exp = j.exp || r.exp; await IDB.set('lic', r); }
    else if (j && /^(revoked|invalid|expired)$/.test(j.code || '')) { await IDB.del('lic'); LIC = { key: null }; toast(j.err || '授權已失效'); route(); }
  } catch (e) { /* 離線：照常使用 */ }
}
const isPaid = () => !!LIC.key;

/* ─────────── 題庫載入（依科目延遲載入）─────────── */
async function loadFree() { if (!FREE) { FREE = await getJSON(V('free.json')); for (const k in FREE) QS[k] = QS[k] || FREE[k]; } }
async function loadSubj(sid) {
  if (SUB[sid].free || PAID[sid] || !isPaid()) return;
  const o = JSON.parse(await decrypt(await fetchEnc(`s_${sid}.enc`), `s_${sid}.enc`));
  Object.assign(QS, o); PAID[sid] = 1;
}
async function ensure(keys) { await loadFree(); const ss = new Set(keys.map(k => KEY2S[k])); for (const s of ss) await loadSubj(s); }
let ELEM_P = null;
function loadElem() {
  if (!isPaid()) return Promise.resolve(false);
  return ELEM_P || (ELEM_P = (async () => { const src = await decrypt(await fetchEnc('elem.enc'), 'elem.enc'); (0, eval)(src); return !!window.elemMarks; })().catch(e => { ELEM_P = null; return false; }));
}
const LAWC = {};
function law(id) { return LAWC[id] || (LAWC[id] = getJSON(V(`law_${id}.json`)).catch(e => { delete LAWC[id]; throw e; })); }

/* 存取規則 */
const accessible = k => isPaid() || subjOf(k).free || yearOf(k) === META.freeYear;
const needsQuota = k => !isPaid() && !subjOf(k).free;
function quota() { const q = LS.get('quota', {}); return q.d === ymd() ? q : { d: ymd(), n: [] }; }
const quotaLeft = () => C.DAILY_FREE - quota().n.length;
function useQuota(k) { const q = quota(); if (!q.n.includes(k)) q.n.push(k); LS.set('quota', q); }

/* ─────────── 熟練度（Leitner 0–5 盒）─────────── */
const BOX_DAYS = [0, 1, 3, 7, 16, 35];
const BOX_NAME = ['還不熟', '練習中', '練習中', '穩固', '穩固', '精熟'];
let RECS = LS.get('rec', {});
const rec = k => RECS[k];
function setRec(k, ok) {
  const r = RECS[k] || { b: 0, n: 0, w: 0 }; r.n++;
  if (ok) r.b = Math.min(5, r.b + 1); else { r.b = 0; r.w++; r.lw = Date.now(); r.out = false; }
  r.d = Date.now() + BOX_DAYS[r.b] * DAY; r.t = Date.now(); r.last = ok ? 1 : 0; RECS[k] = r; LS.set('rec', RECS);
  const L = LS.get('log', {}), d = ymd(); L[d] = L[d] || { n: 0, ok: 0 }; L[d].n++; if (ok) L[d].ok++; LS.set('log', L);
}
function order(keys) { const now = Date.now(); return keys.map(k => { const r = rec(k); return [k, !r ? 1 : r.b < 3 && r.d <= now ? 0 : r.d <= now ? 2 : r.b < 3 ? 3 : 4, r ? r.b : 0, Math.random()]; }).sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[3] - b[3]).map(x => x[0]); }
const dueKeys = () => { const now = Date.now(); return Object.keys(RECS).filter(k => KEY2S[k] && RECS[k].d <= now && accessible(k)); };
const wrongKeys = () => Object.keys(RECS).filter(k => KEY2S[k] && RECS[k].w > 0 && RECS[k].b < 3 && !RECS[k].out).sort((a, b) => (RECS[b].lw || 0) - (RECS[a].lw || 0));
function streak() { const L = LS.get('log', {}); let n = 0, d = new Date(); if (!L[ymd(d)]) d = new Date(Date.now() - DAY); while (L[ymd(d)]) { n++; d = new Date(d.getTime() - DAY); } return n; }
function subjStat(s) { let done = 0, ok = 0, firm = 0; for (const k of s.keys) { const r = RECS[k]; if (!r) continue; done++; if (r.last) ok++; if (r.b >= 3) firm++; } return { done, ok, firm }; }
function dailyKeys() {
  let st = LS.get('daily'); const paid = isPaid();
  if (!st || st.d !== ymd() || st.paid !== paid) {
    const all = Object.keys(KEY2S).filter(k => !subjOf(k).free && (paid || yearOf(k) === META.freeYear));
    const fresh = all.filter(k => !RECS[k]);
    const pick = shuffle(fresh.length >= 10 ? fresh : all, seeded(ymd() + devId())).slice(0, 10);
    st = { d: ymd(), keys: pick, paid }; LS.set('daily', st);
  }
  return st.keys;
}
function examDays() { const t = new Date(META.exam.date + 'T00:00:00+08:00').getTime(); return Math.max(0, Math.ceil((t - Date.now()) / DAY)); }

/* ─────────── 路由與畫面框架 ─────────── */
const VIEWS = {}, AFTER = {};
let CUR = '';
/* 考點（每題頂端、手寫風；點了跳到知識地圖的那一條） */
function kpText(q) { let c = (q.c || '').replace(/[（(]官方送分[)）]/g, '').replace(/^法學英文[:：]\s*/, '').trim(); const L = (q.law || [])[0];
  if (L && !/§/.test(c)) c += `（${L[0].replace('中華民國', '')}§${L[1]}）`; return c; }
function kpLaw(q) { const L = (q.law || [])[0]; if (!L) return null; const s = META.subjects.find(x => x.id === q.s); const l = s && s.laws.find(x => x.name === L[0] && x.n); return l ? [q.s, l.id, L[1]] : null; }
function kpHTML(q) { const t = kpText(q); if (!t) return ''; const g = kpLaw(q);
  return g ? `<button class="kph" data-act="kpGo" data-kp='${esc(JSON.stringify(g))}'><span class="kpl">考點</span>${esc(t)}<span class="kpa">→ 看條文</span></button>` : `<button class="kph" data-act="kpGo" data-kp='${esc(JSON.stringify([q.s]))}'><span class="kpl">考點</span>${esc(t)}<span class="kpa">→ 本科${SUB[q.s] && SUB[q.s].topics ? '主題' : '地圖'}</span></button>`; }
function go(h) { if (location.hash === h) route(); else location.hash = h; }
function back() { if (history.length > 1 && CUR !== '#/today') history.back(); else go('#/today'); }
addEventListener('hashchange', route);
async function route() {
  const h = location.hash || '#/today'; CUR = h;
  const [, name, ...args] = h.split('/');
  const v = VIEWS[name] ? name : 'today';
  document.body.className = '';
  try {
    const html = await VIEWS[v](...args.map(decodeURIComponent));
    if (CUR !== h) return;   // 期間又換頁
    $('#view').innerHTML = html; tabs(v);
    if (AFTER[v]) AFTER[v](...args.map(decodeURIComponent));
    if (!h.startsWith('#/quiz')) scrollTo(0, 0);
  } catch (e) { console.error(e); $('#view').innerHTML = `<div class="empty"><div class="big">⚠️</div><b>載入失敗</b>${navigator.onLine ? '請稍後再試。' : '目前離線，這部分內容還沒下載到手機。'}<br><br><button class="btn sec2" onclick="location.reload()">重新整理</button></div>`; }
}
function tabs(v) {
  const T = [['today', '今日', ICON.today], ['subjects', '科目', ICON.subj], ['wrong', '錯題本', ICON.wrong], ['stats', '統計', ICON.stats], ['me', '我的', ICON.me]];
  const top = { today: 'today', subjects: 'subjects', s: 'subjects', law: 'subjects', wrong: 'wrong', stats: 'stats', me: 'me', legal: 'me', about: 'me' }[v];
  $('#tabs').innerHTML = T.map(([k, l, i]) => `<button data-go="#/${k}" class="${top === k ? 'on' : ''}" aria-label="${l}">${i}<span>${l}</span></button>`).join('');
}
function nav(title, opt = {}) { document.body.classList.add('hasNav'); return `<div class="nav"><button class="bk" data-act="back">${esc(opt.back || '返回')}</button><div class="t">${esc(title)}</div><div class="r">${opt.right || ''}</div></div>`; }
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
  const a = e.target.closest('[data-act]'); if (a && ACT[a.dataset.act]) { e.preventDefault(); ACT[a.dataset.act](a, e); }
});
const ACT = {
  back: () => back(),
  paywall: () => paywall(),
  license: () => licenseSheet(),
  closeSheet: () => closeSheet(),
  async practice(b) { await startQuiz(b.dataset.title, JSON.parse(b.dataset.keys || '[]'), { limit: +b.dataset.limit || 0, from: CUR }); },
  async subjPractice(b) {
    const s = SUB[b.dataset.s], mode = b.dataset.mode;
    let keys = s.keys;
    if (mode === 'wrong') keys = wrongKeys().filter(k => KEY2S[k] === s.id);
    if (mode === 'rand') keys = shuffle(keys);
    await startQuiz(s.name + (mode === 'wrong' ? '・錯題' : mode === 'rand' ? '・隨機' : ''), keys, { limit: 20, from: CUR, keepOrder: mode === 'rand' });
  }
};

/* ─────────── 底部抽屜 ─────────── */
function sheet(html) { const s = $('#sheet'); $('#sheetBody').innerHTML = html; s.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('show'))); }
function closeSheet() { const s = $('#sheet'); s.classList.remove('show'); setTimeout(() => s.classList.remove('on'), 280); }
$('#sheet .bd').onclick = closeSheet;
const FEATURES = [
  ['全部 15 科、2,700 題', '107–115 年司律一試全部考古題，民法、刑法、行政法、商事法…一次到位'],
  ['每題白話詳解＋逐選項說明', '答案為什麼對、其他選項錯在哪，一眼看懂'],
  ['法條知識地圖', '依全國法規資料庫編章節架構，看出哪一章最常考，點進去就練'],
  ['間隔重複自動排複習', '答錯的隔天回來、答對的越隔越久，考前每題都穩'],
  ['要件筆記', '題目裡的關鍵事實直接標出要檢查的構成要件與條號（刑法、刑訴、公司、證交、保險）'],
  ['錯題本與進度統計', '每科熟練度、正確率、連續天數，知道下一步該讀什麼']
];
function paywall(reason) {
  const buy = C.BUY_URL ? `<a class="btn gold" href="${esc(C.BUY_URL)}" target="_blank" rel="noopener">購買完整版　NT$ ${C.PRICE}</a>` : `<button class="btn gold" disabled>購買即將開放</button>`;
  sheet(`${reason ? `<div class="kpt" style="margin:0 0 12px">${esc(reason)}</div>` : ''}
  <div style="text-align:center;margin:6px 0 14px"><img src="icon180.png" alt="" style="width:64px;height:64px;border-radius:15px"><h2 style="margin:10px 0 2px;font-size:24px">解鎖一試通完整版</h2>
  <div class="price">NT$ ${C.PRICE}<small>一次付清・${esc(C.SEASON)}</small></div><div class="sub">使用至 ${esc(C.SEASON_END.replace(/-/g, '/'))}，不自動續訂</div></div>
  <div class="stack" style="margin-bottom:16px">${buy}<button class="btn plain" data-act="license">我已購買，輸入序號</button></div>
  <div class="card pad"><ul class="feat">${FEATURES.map(([a, b]) => `<li><span class="ck">✓</span><span><b>${esc(a)}</b><br><span class="sub">${esc(b)}</span></span></li>`).join('')}</ul></div>
  <p class="foot" style="margin:6px 4px 0">付款由 Gumroad 處理，付款後序號會寄到你的信箱。一組序號可用於 ${C.MAX_DEVICES} 台裝置（同一支手機的 Safari 與主畫面 App 分開計算）。數位內容於你輸入序號後即提供完成。</p>`);
}
function licenseSheet() {
  sheet(`<h2 style="margin:6px 0 4px;font-size:22px">輸入序號</h2><p class="sub" style="margin:0 0 14px">購買後 Gumroad 寄給你的序號（License key），格式像 XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX。</p>
  <input id="licIn" class="tf" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="貼上序號" inputmode="text">
  <div id="licMsg" class="msg"></div>
  <div class="stack" style="margin-top:8px"><button class="btn" id="licGo">驗證並解鎖</button><button class="btn plain" data-act="closeSheet">取消</button></div>
  <p class="foot" style="margin:6px 4px 0">驗證時只會送出序號與一組隨機裝置代號，不會上傳你的作答紀錄。</p>`);
  const inp = $('#licIn'), btn = $('#licGo');
  setTimeout(() => inp.focus(), 350);
  const run = async () => {
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> 驗證中…'; $('#licMsg').className = 'msg'; $('#licMsg').textContent = '';
    const r = await activate(inp.value);
    if (r.ok) {
      $('#licMsg').className = 'msg ok'; $('#licMsg').textContent = r.test ? '測試序號驗證成功' : '驗證成功';
      for (const k in PAID) delete PAID[k]; LS.del('daily');
      setTimeout(() => { closeSheet(); toast(r.test ? '已解鎖（測試授權）' : '已解鎖完整版，祝金榜題名！'); route(); }, 600);
    } else { btn.disabled = false; btn.textContent = '驗證並解鎖'; $('#licMsg').className = 'msg err'; $('#licMsg').textContent = r.err; }
  };
  btn.onclick = run; inp.onkeydown = e => { if (e.key === 'Enter') run(); };
}

/* ─────────── 今日 ─────────── */
VIEWS.today = async () => {
  if (!LS.get('seen')) { LS.set('seen', 1); setTimeout(() => go('#/about/welcome'), 0); }
  const due = dueKeys(), daily = dailyKeys(), dn = daily.filter(k => RECS[k] && RECS[k].t >= new Date(ymd() + 'T00:00:00').getTime()).length;
  const L = LS.get('log', {})[ymd()] || { n: 0, ok: 0 };
  const last = LS.get('lastSubj');
  const d = examDays(), ex = META.exam;
  const dt = new Date(ex.date + 'T00:00:00+08:00'); const wd = '日一二三四五六'[dt.getDay()];
  return `<h1 class="lt">今日</h1>
  <div class="cd"><div class="k">距離 ${esc(ex.name)}</div><div class="n">${d}<small>天</small></div>
   <div class="d">${dt.getFullYear() - 1911} 年 ${dt.getMonth() + 1} 月 ${dt.getDate()} 日（${wd}）・報名 ${esc(ex.reg)}<br><a href="${esc(ex.src)}" target="_blank" rel="noopener">資料來源：${esc(ex.srcNote)}</a></div></div>
  <div class="sec">今天要做的事</div>
  <div class="list">
   <button class="row" data-act="practice" data-title="待複習" data-keys='${esc(JSON.stringify(due))}'><span class="ic" style="background:#E0352B">↻</span><span class="tx"><b>待複習</b><small>${due.length ? '這些題目今天該回來看一次了' : '目前沒有到期的題目'}</small></span><span class="rt">${due.length}<span class="chev"></span></span></button>
   <button class="row" data-act="practice" data-title="每日 10 題" data-keys='${esc(JSON.stringify(daily))}'><span class="ic" style="background:#0A5BD3">10</span><span class="tx"><b>每日 10 題</b><small>${isPaid() ? '每天從你還沒做過的題目挑 10 題' : '從各科 109 年試閱題挑 10 題（免費）'}</small></span><span class="rt">${dn}/10<span class="chev"></span></span></button>
   ${last && SUB[last] ? `<button class="row" data-go="#/s/${last}"><span class="ic" style="background:${SUBJ_COLOR[last]}">${esc(SUB[last].name[0])}</span><span class="tx"><b>繼續：${esc(SUB[last].name)}</b><small>上次練到這一科</small></span><span class="rt"><span class="chev"></span></span></button>` : `<button class="row" data-go="#/s/con"><span class="ic" style="background:${SUBJ_COLOR.con}">憲</span><span class="tx"><b>從憲法開始</b><small>憲法 120 題全部免費</small></span><span class="rt"><span class="chev"></span></span></button>`}
  </div>
  <div class="sec">今天</div>
  <div class="grid2"><div class="tile"><div class="k">作答</div><div class="v">${L.n}<small>題</small></div></div><div class="tile"><div class="k">正確率</div><div class="v">${L.n ? Math.round(L.ok / L.n * 100) : '–'}<small>${L.n ? '%' : ''}</small></div></div>
   <div class="tile"><div class="k">連續天數</div><div class="v">${streak()}<small>天</small></div></div><div class="tile" data-go="#/wrong"><div class="k">錯題本</div><div class="v">${wrongKeys().length}<small>題</small></div></div></div>
  ${isPaid() ? '' : `<div style="margin-top:22px"><button class="upsell" data-act="paywall"><span class="ic" style="width:40px;height:40px;border-radius:10px;background:linear-gradient(135deg,#0A5BD3,#3B2FC9);display:grid;place-items:center;color:#fff;font-weight:800;flex:none">全</span><span style="flex:1"><b>解鎖 15 科 2,700 題</b><small>詳解、知識地圖、要件筆記、自動排複習・NT$ ${C.PRICE} 一次付清</small></span><span class="chev"></span></button></div>`}`;
};

/* ─────────── 科目 ─────────── */
VIEWS.subjects = async () => {
  let h = '<h1 class="lt">科目</h1>';
  for (const sec of SEC_ORDER) {
    const ss = META.subjects.filter(s => s.sec === sec);
    h += `<div class="sec">${esc(SEC_NAME[sec])}</div><div class="list">` + ss.map(s => {
      const st = subjStat(s), open = isPaid() || s.free;
      const tag = s.free ? '<span class="pill g">免費</span>' : open ? '' : `<span class="pill">試閱 ${s.nfree}</span>`;
      return `<button class="row" data-go="#/s/${s.id}">${ring(st.firm / s.n, SUBJ_COLOR[s.id])}<span class="tx"><b>${esc(s.name)} ${open ? '' : ICON.lock}</b><small>${s.n} 題・做過 ${st.done}・穩固 ${st.firm}</small></span><span class="rt">${tag}<span class="chev"></span></span></button>`;
    }).join('') + '</div>';
  }
  h += `<p class="foot">圓環＝穩固題數比例（連續答對 3 次以上）。題目來源：考選部 107–115 年司法官／律師第一試試題。</p>`;
  return h;
};

VIEWS.s = async (sid, tab) => {
  const s = SUB[sid]; if (!s) return go('#/subjects');
  LS.set('lastSubj', sid);
  tab = tab || (s.laws.some(l => l.n) || s.topics ? 'map' : 'year');
  const st = subjStat(s), open = isPaid() || s.free, wn = wrongKeys().filter(k => KEY2S[k] === sid).length;
  let h = nav(s.name, { back: '科目' }) + `<h1 class="lt" style="margin-top:14px">${esc(s.name)}</h1>
  <div class="grid2"><div class="tile"><div class="k">做過</div><div class="v">${st.done}<small>/ ${s.n}</small></div></div><div class="tile"><div class="k">穩固</div><div class="v">${st.firm}<small>題</small></div></div></div>
  ${open ? '' : `<div class="kpt" style="margin-top:12px">免費版可練本科 ${META.freeYear} 年試閱題（每天 ${C.DAILY_FREE} 題）。<a href="#" data-act="paywall">解鎖全部 ${s.n} 題 ›</a></div>`}
  <div class="stack" style="margin-top:14px"><button class="btn" data-act="subjPractice" data-s="${sid}" data-mode="srs">開始練習</button>
  <div class="grid2"><button class="btn sec2" data-act="subjPractice" data-s="${sid}" data-mode="rand">隨機 20 題</button><button class="btn sec2" data-act="subjPractice" data-s="${sid}" data-mode="wrong" ${wn ? '' : 'disabled'}>錯題 ${wn}</button></div></div>
  <p class="foot" style="margin-top:8px">「開始練習」先出還不熟、到期該複習的題目，一輪 20 題。</p>
  <div class="seg" style="margin-top:22px"><button class="${tab === 'map' ? 'on' : ''}" data-go="#/s/${sid}/map">${s.topics ? '主題' : '知識地圖'}</button><button class="${tab === 'year' ? 'on' : ''}" data-go="#/s/${sid}/year">歷屆試題</button></div>`;
  if (tab === 'year') {
    const ys = [...new Set(s.keys.map(yearOf))].sort((a, b) => b - a);
    h += '<div class="list">' + ys.map(y => {
      const ks = s.keys.filter(k => yearOf(k) === y), done = ks.filter(k => RECS[k]).length, can = ks.some(accessible);
      return `<button class="row" data-act="${can ? 'practice' : 'paywall'}" data-title="${esc(s.name)}・${y} 年" data-keys='${esc(JSON.stringify(ks))}'><span class="tx"><b>${y} 年 ${can ? '' : ICON.lock}</b><small>${ks.length} 題・做過 ${done}</small></span><span class="rt">${y === META.freeYear && !open ? '<span class="pill">試閱</span>' : ''}<span class="chev"></span></span></button>`;
    }).join('') + '</div>';
  } else if (s.topics) {
    h += '<div class="list">' + s.topics.map(([t, ks]) => { const can = ks.some(accessible); return `<button class="row" data-act="${can ? 'practice' : 'paywall'}" data-title="${esc(s.name)}・${esc(t)}" data-keys='${esc(JSON.stringify(ks))}'><span class="tx"><b>${esc(t)} ${can ? '' : ICON.lock}</b><small>${ks.length} 題・做過 ${ks.filter(k => RECS[k]).length}</small></span><span class="rt"><span class="chev"></span></span></button>`; }).join('') + '</div><p class="foot">本科沒有單一法典，依考點分主題。</p>';
  } else {
    const ls = s.laws.filter(l => l.n);
    h += '<div class="list">' + ls.map(l => `<button class="row" data-go="#/law/${sid}/${l.id}"><span class="tx"><b>${esc(l.name)}</b><small>${l.k} 條・考過 ${l.n} 題・修正 ${l.mod.slice(0, 4)}/${+l.mod.slice(4, 6)}/${+l.mod.slice(6)}</small></span><span class="rt"><span class="cnt">${l.n}</span><span class="chev"></span></span></button>`).join('') + '</div>';
    h += `<p class="foot">依全國法規資料庫的編、章、節排列，數字是 107–115 年考過的題數（只算題目直接引用的條文；考大法官解釋、學說概念的題目在「歷屆試題」）。${s.laws.some(l => !l.n) ? '未列出的法規在這幾年沒有題目直接引用。' : ''}</p>`;
  }
  return h;
};

/* 法條架構樹 */
VIEWS.law = async (sid, lid) => {
  const s = SUB[sid], L = s && s.laws.find(l => l.id === lid); if (!L) return go('#/subjects');
  const j = await law(lid);
  window.__TREE = { sid, j, nodes: [], lid };
  const keysOf = n => { const ks = new Set(); (function w(x) { x.a.forEach(a => (j.hits[a] || []).forEach(k => ks.add(k))); x.c.forEach(w); })(n); return [...ks]; };
  const T = window.__TREE, HWA = new Set(j.hwa || []);
  const artBtn = a => `<button class="art" data-art="${esc(a)}"><span class="nm">第 ${esc(a)} 條${HWA.has(a) ? '<span class="hwtag">✍︎筆記</span>' : ''}</span><span class="cnt">${j.hits[a].length}</span></button>`;
  function node(n, depth) {
    const id = T.nodes.push(n) - 1;
    const arts = n.a.filter(a => j.hits[a]);
    const inner = n.c.filter(c => c.n).map(c => node(c, depth + 1)).join('') + arts.map(artBtn).join('');
    return `<details${depth < 1 ? ' open' : ''}><summary><span class="tw"></span><span class="nm">${esc(n.t)}</span><span class="cnt">${n.n}</span><span class="drill" data-node="${id}">練</span></summary><div class="kids">${inner}</div></details>`;
  }
  const top = j.tree.c.length ? j.tree.c.filter(c => c.n).map(c => node(c, 1)).join('') + j.tree.a.filter(a => j.hits[a]).map(artBtn).join('')
    : j.tree.a.filter(a => j.hits[a]).map(artBtn).join('');
  T.root = keysOf(j.tree); T.keysOf = keysOf;
  return nav(L.name, { back: s.name }) + `<div id="lawv"><h1 class="lt" style="margin-top:14px;font-size:28px">${esc(L.name)}</h1>
  <p class="sub" style="margin:-6px 4px 14px">考過 ${L.n} 題・點「練」做這一章的題目，點條號看條文與考題。</p>
  <button class="btn" data-node="root" style="margin-bottom:14px">練整部 ${esc(L.name)}（${T.root.length} 題）</button>
  <div class="list tree">${top}</div>
  <p class="foot">條文來源：<a href="${esc(j.url)}" target="_blank" rel="noopener">全國法規資料庫</a>（本法修正日 ${esc(L.mod)}；資料庫版本 ${esc(META.upd)}）</p></div>`;
};
AFTER.law = () => {
  const T = window.__TREE;
  $('#lawv').addEventListener('click', async e => {
    const d = e.target.closest('[data-node]');
    if (d) { e.preventDefault(); e.stopPropagation(); const ks = d.dataset.node === 'root' ? T.root : T.keysOf(T.nodes[+d.dataset.node]); const t = d.dataset.node === 'root' ? T.j.name : T.nodes[+d.dataset.node].t; await startQuiz(t.replace(/^第\s*\S+\s*[編章節款目]\s*/, '') || t, ks, { limit: 20, from: CUR }); return; }
    const a = e.target.closest('[data-art]');
    if (a) {
      const no = a.dataset.art, ks = T.j.hits[no] || [], can = ks.filter(accessible);
      await ensure(can);
      const an = hwOn() ? await lawHW(T.j, T.lid) : null, A = an && an[no];
      sheet(`<h2 style="margin:6px 0 8px;font-size:21px">${esc(T.j.name)} 第 ${esc(no)} 條</h2>${artHTML(T.j.arts[no] || '', A, (T.j.hwa || []).includes(no))}
      <div class="sec" style="margin-left:4px">考過的題目（${ks.length}）</div><div class="list">${ks.map(k => { const q = QS[k]; return `<div class="row"><span class="tx"><b>${q ? esc(q.c || q.st.slice(0, 30)) : '（完整版）' + ICON.lock}</b><small>${k.split('-')[0]} 年・第 ${k.split('-')[2]} 題</small></span></div>`; }).join('')}</div>
      <div class="stack" style="margin-top:14px"><button class="btn" id="artGo">${can.length ? `練這 ${can.length} 題` : '解鎖完整版'}</button></div>`);
      $('#artGo').onclick = () => { closeSheet(); if (can.length) startQuiz(`${T.j.name} §${no}`, ks, { from: CUR }); else paywall(); };
    }
  });
};


/* 條文手寫筆記：免費科目在 law 檔裡；其他科加密在 la_<id>.enc（完整版才解得開） */
const LAWHW = {};
async function lawHW(j, lid) {
  if (j.hw) return j.hw;
  if (!isPaid() || !(j.hwa || []).length) return null;
  if (!LAWHW[lid]) LAWHW[lid] = decrypt(await fetchEnc(`la_${lid}.enc`), `la_${lid}.enc`).then(t => JSON.parse(t)).catch(e => { delete LAWHW[lid]; return null; });
  return LAWHW[lid];
}
function artHTML(text, A, locked) {
  const card = inner => `<div class="card pad arttx${A ? ' hasHw' : ''}">${inner}</div>`;
  if (!A) return card(esc(text)) + (locked && !isPaid() && hwOn() ? `<p class="foot">✍︎ 這條有學霸手寫筆記（要件拆解、常考陷阱），<a href="#" data-act="paywall">完整版</a>可看。</p>` : '');
  const body = glue(spans(text, A.hl)).map(x => x.m == null ? esc(x.t) : hwMark(esc(x.t), A.hl[x.m][1], 'hwh', x.t.length, x.p)).join('');
  let n = '';
  if (A.req) n += `<div class="mg"><b>要件</b><div>${A.req.map(r => `<div>${esc(r)}</div>`).join('')}</div></div>`;
  if (A.eff) n += `<div class="mg"><b>效果</b><div>${esc(A.eff)}</div></div>`;
  if (A.mn) n += `<div class="mg"><b>口訣</b><div><span class="mn">${esc(A.mn)}</span></div></div>`;
  if (A.tp) n += `<div class="mg"><b>陷阱</b><div>${A.tp.map(([t, k]) => `<div class="tp">${esc(t)} <span class="hwq" role="button" tabindex="0" data-act="hwQ" data-k="${esc(k)}">${esc(k.split('-')[0])}年第${esc(k.split('-')[2])}題</span></div>`).join('')}</div></div>`;
  return card(body) + (n ? `<div class="margin">${n}</div>` : '');
}

/* ─────────── 刷題 ─────────── */
let QZ = null;
async function startQuiz(title, keys, opt = {}) {
  if (!keys.length) { toast('這裡目前沒有題目'); return; }
  const can = keys.filter(accessible);
  if (!can.length) { paywall(`「${title}」需要完整版`); return; }
  if (!isPaid() && can.some(needsQuota) && quotaLeft() <= 0 && !can.some(k => !needsQuota(k))) { paywall(`今天的 ${C.DAILY_FREE} 題免費額度用完了，明天再來，或解鎖完整版無限練習。`); return; }
  await ensure(can);
  let list = opt.keepOrder ? can : order(can);
  if (opt.limit) list = list.slice(0, opt.limit);
  QZ = { title, list, i: 0, ok: 0, done: 0, ans: null, from: opt.from || '#/today', locked: keys.length - can.length, wrongs: [] };
  go('#/quiz');
}
const TRAP = /(何者(?:正確|錯誤|有誤|不正確|為非|為是)?|錯誤|不正確|有誤|不得|不能|不應|無須|毋庸|不必|不以|不受|並非|非屬|除外|例外|僅|唯一|均應|均得|一律|必須|始得|當然|無效|得撤銷|效力未定|不生效力|全部|任何)/g;
function basic(t, on) { let h = esc(t); if (!on) return h; return h.replace(TRAP, '<span class="trap">$1</span>').replace(/(?<![自知利異])([甲乙丙丁戊己庚])(?![方說案])/g, '<span class="ppl">$1</span>'); }
/* ─────────── 學霸手寫筆記：直接寫在題目、選項、條文上 ─────────── */
const hwOn = () => LS.get('hw', true);
const accepted = q => q.aa || (q.a < 0 ? [0, 1, 2, 3] : [q.a]);
// 依畫線片段切段：marks = [[片段, 小標]]；回傳 [{t, m:index|null}]
const PUNC = /^[，。；、：）」』？！,.;:)]+/;
function glue(segs) { for (let i = 0; i + 1 < segs.length; i++) if (segs[i].m != null && segs[i + 1].m == null) { const m = segs[i + 1].t.match(PUNC); if (m) { segs[i].p = m[0]; segs[i + 1].t = segs[i + 1].t.slice(m[0].length); } } return segs; }
function spans(text, marks) {
  const hit = [];
  (marks || []).forEach(([t], i) => { if (!t) return; let from = 0, at; while ((at = text.indexOf(t, from)) >= 0) { if (!hit.some(h => at < h.b && at + t.length > h.a)) { hit.push({ a: at, b: at + t.length, i }); break; } from = at + 1; } });
  hit.sort((x, y) => x.a - y.a); const out = []; let p = 0;
  hit.forEach(h => { if (h.a > p) out.push({ t: text.slice(p, h.a), m: null }); out.push({ t: text.slice(h.a, h.b), m: h.i }); p = h.b; });
  if (p < text.length) out.push({ t: text.slice(p), m: null }); return out;
}
// 手寫畫線＋小標：短片段在字下方寫小標，長片段畫線後把小標接在後面
function hwMark(inner, label, cls, len, punc = '') {
  const pu = punc ? esc(punc) : '';
  if (!label) return `<span class="${cls}">${inner}</span>${pu}`;
  return len <= 12 ? `<span class="hwk"><span class="ht"><span class="${cls}">${inner}</span>${pu}</span><span class="hl">${esc(label)}</span></span>`
    : `<span class="${cls}">${inner}</span>${pu}<span class="hl in">${esc(label)}</span>`;
}
function stemHTML(q, marks, elOn) {
  QZ.el = [];
  if (hwOn() && q.hw) {
    const h = glue(spans(q.st, q.hw.m)).map(x => x.m == null ? basic(x.t, marks) : hwMark(basic(x.t, marks), q.hw.m[x.m][1], 'hwu', x.t.length, x.p)).join('');
    return { h, el: false, hw: true };
  }
  let ms = [];
  if (elOn && window.elemMarks) { const nm = SUB[q.s].name; ms = window.elemMarks(q.st, [nm]); }
  QZ.el = ms;
  if (!ms.length) return { h: basic(q.st, marks), el: false };
  let h = '', p = 0;
  ms.forEach((m, i) => { h += basic(q.st.slice(p, m.a), marks) + `<span class="el" data-el="${i}" data-t="${esc(m.tag)}${m.art ? ' §' + esc(m.art) : ''}">${basic(q.st.slice(m.a, m.b), marks)}</span>`; p = m.b; });
  return { h: h + basic(q.st.slice(p), marks), el: true };
}
const HWV = { T: '✓', A: '✓', F: '✗', X: '✗', '?': '？' };
const lawShort = r => { const [l, n] = r.split('|'); return ({ '中華民國刑法': '刑法', '中華民國憲法': '憲法', '中華民國憲法增修條文': '增修', '涉外民事法律適用法': '涉民', '刑事訴訟法': '刑訴', '民事訴訟法': '民訴' }[l] || l) + '§' + n; };
// 選項：show＝顯示紅筆批改（作答後或偷看）
function optHTML(q, j, marks, show) {
  const o = q.o[j], hw = show && hwOn() && q.hw && q.hw.o[j];
  if (!hw) return `${basic(o, marks)}<span class="ox" hidden></span>`;
  const good = hw.v === 'T' || hw.v === 'A', qm = hw.v === '?';
  const body = hw.w ? spans(o, [[hw.w, '']]).map(x => x.m == null ? basic(x.t, marks) : `<span class="${good || qm ? 'hwg' : x.t.length > 10 ? 'hwu' : 'hwc'}">${basic(x.t, marks)}</span>`).join('') : basic(o, marks);
  const refs = (hw.r || []).map(r => `<span class="hwr" role="button" tabindex="0" data-act="hwRef" data-r="${esc(r)}">${esc(lawShort(r))}</span>`).join('');
  return `<span class="hwv ${good ? 'g' : qm ? 'q' : 'b'}" aria-label="${good ? '這句正確' : qm ? '送分' : '這句錯誤'}">${HWV[hw.v]}</span>${body}<span class="hwf">${good || qm ? '' : '→ '}${esc(hw.f)}${hw.k ? '<sup class="hwk2" title="詳解與條文未直接寫到，依通說補充">＊</sup>' : ''}${refs}</span><span class="ox" hidden></span>`;
}
function showOpts(q, marks) {
  $$('.opt').forEach(x => { const j = +x.dataset.j; x.querySelector('.ot').innerHTML = optHTML(q, j, marks, true); x.classList.add('hwo'); });
  if (!$('.hwlegend')) $('.opts').insertAdjacentHTML('afterend', `<p class="hwlegend">${q.hw.p === 'sel' ? '紅筆：✓＝本題答案、✗＝不是答案；畫線的是關鍵字' : q.hw.p === 'void' ? '本題送分，紅筆只寫各選項的觀念' : '紅筆：✓＝這句敘述正確、✗＝這句錯；圈起來的是錯的地方'}${q.hw.o.some(o => o.k) ? '；＊＝依通說補充' : ''}</p>`);
}
function bodyHTML(b) {
  const T = [['⚖️', '法條', 'law'], ['🔑', '重點', 'key'], ['✅', '正解', 'ok'], ['❌', '其他選項', 'no'], ['⚠️', '注意', 'key'], ['💡', '提醒', 'key'], ['📌', '重點', 'key']];
  return String(b || '').split('\n').map(x => x.trim()).filter(Boolean).map(line => {
    for (const [e, l, c] of T) if (line.startsWith(e)) {
      let t = line.slice(e.length).replace(/^️/, '').trim().replace(/^(法條|要記|答案|重點)\s*[:：]\s*/, '');
      return `<p class="ln ${c}"><span class="lb">${l}</span>${esc(t)}</p>`;
    }
    return `<p class="ln">${esc(line)}</p>`;
  }).join('');
}
function dgHTML(dg) {
  const ns = (dg.n || []).map(x => { const [n, r] = String(x).split('|'); return { n, r }; }); if (ns.length < 2) return dg.p ? `<div class="dg"><div class="pt">📌 ${esc(dg.p)}</div></div>` : '';
  const W = 340, H = ns.length <= 2 ? 140 : 220, cx = W / 2, cy = H / 2, R = ns.length <= 2 ? 112 : 118;
  ns.forEach((p, i) => { const a = ns.length <= 2 ? Math.PI * (i ? 0 : 1) : (-Math.PI / 2 + 2 * Math.PI * i / ns.length); p.x = cx + R * Math.cos(a); p.y = cy + (ns.length <= 2 ? 0 : (H / 2 - 38) * Math.sin(a)); });
  const idx = Object.fromEntries(ns.map((p, i) => [p.n, i]));
  const es = (dg.e || []).map(x => { const [ab, l] = String(x).split('|'); const [a, b] = ab.split('>'); return { a: ns[idx[a]], b: ns[idx[b]], l }; }).filter(e => e.a && e.b);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="當事人關係圖"><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>`;
  es.forEach(e => { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d; const x1 = e.a.x + ux * 25, y1 = e.a.y + uy * 25, x2 = e.b.x - ux * 27, y2 = e.b.y - uy * 27;
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-opacity=".5" stroke-width="1.6" marker-end="url(#ar)"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity=".85">${esc((e.l || '').slice(0, 16))}</text>`; });
  ns.forEach(p => { s += `<circle cx="${p.x}" cy="${p.y}" r="23" fill="var(--acc)" fill-opacity=".13" stroke="var(--acc)" stroke-width="1.4"/><text x="${p.x}" y="${p.y + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${esc(p.n.slice(0, 3))}</text>${p.r ? `<text x="${p.x}" y="${p.y + 39}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity=".7">${esc(p.r)}</text>` : ''}`; });
  return `<div class="dg">${s}</svg>${dg.p ? `<div class="pt">📌 ${esc(dg.p)}</div>` : ''}</div>`;
}
VIEWS.quiz = async () => {
  if (!QZ) { setTimeout(() => go('#/today'), 0); return ''; }
  document.body.classList.add('noTab');
  if (QZ.i >= QZ.list.length) return quizDone();
  const k = QZ.list[QZ.i], q = QS[k];
  if (needsQuota(k) && !quota().n.includes(k) && quotaLeft() <= 0) return quizDone(true);
  const marks = LS.get('marks', true), elOn = LS.get('elem', true) && isPaid();
  if (elOn) await loadElem();
  const st = stemHTML(q, marks, elOn);
  const s = SUB[q.s], r = rec(k);
  return `<div class="qtop"><button class="x" data-act="quitQuiz" aria-label="結束">${ICON.x}</button><div class="pb"><i style="width:${QZ.i / QZ.list.length * 100}%"></i></div><div class="c">${QZ.i + 1} / ${QZ.list.length}</div></div>
   <div class="qmeta"><span class="pill" style="background:${SUBJ_COLOR[q.s]}1f;color:${SUBJ_COLOR[q.s]}">${esc(s.name)}</span><span>${q.y} 年・${esc(q.sec)}・第 ${q.no} 題</span>${r ? `<span class="pill ${r.b >= 3 ? 'g' : 'o'}">${BOX_NAME[r.b]}</span>` : '<span class="pill">新題</span>'}</div>
   ${kpHTML(q)}<div class="card"><div class="stem${st.el ? ' hasEl' : ''}${st.hw ? ' hasHw' : ''}">${st.h}</div><div id="elBox"></div></div>
   <div class="tools">${q.hw ? `<button class="chip hwchip ${hwOn() ? 'on' : ''}" data-act="tHw">✍︎ 手寫筆記</button>${hwOn() ? '<button class="chip" data-act="hwPeek" id="peekBtn">偷看批改</button>' : ''}` : ''}<button class="chip ${marks ? 'on' : ''}" data-act="tMarks">審題標記</button>${st.hw ? '' : isPaid() ? `<button class="chip ${elOn ? 'on' : ''}" data-act="tElem">要件筆記</button>` : `<button class="chip" data-act="paywall">要件筆記 ${ICON.lock}</button>`}</div>
   <div id="kpt"></div>
   <div class="opts">${q.o.map((o, j) => `<button class="opt" data-j="${j}"><span class="L">${'ABCD'[j]}</span><span class="ot">${optHTML(q, j, marks, false)}</span></button>`).join('')}</div>
   <div id="exp"></div>
   <div class="dock" id="dock"><button class="btn sec2" data-act="toggleWrongBook" id="wbBtn" style="flex:0 0 auto;width:auto;padding:0 16px">加入錯題本</button><button class="btn" data-act="next">${QZ.i + 1 >= QZ.list.length ? '完成' : '下一題'}</button></div>`;
};
function quizDone(quotaOut) {
  document.body.classList.add('noTab');
  const pct = QZ.done ? Math.round(QZ.ok / QZ.done * 100) : 0;
  return `<div class="qtop"><button class="x" data-act="quitQuiz" aria-label="結束">${ICON.x}</button><div class="pb"><i style="width:100%"></i></div><div class="c"></div></div>
  <div class="empty" style="padding-top:30px"><div class="big">${quotaOut ? '🌙' : pct >= 80 ? '🎉' : '💪'}</div><b>${quotaOut ? `今天的 ${C.DAILY_FREE} 題免費額度用完了` : '這一輪完成'}</b>答對 ${QZ.ok} / ${QZ.done} 題${QZ.done ? `（${pct}%）` : ''}<br>${QZ.wrongs.length ? '答錯的題目已放進錯題本，明天會再出現。' : ''}</div>
  ${QZ.locked && !isPaid() ? `<div class="kpt" style="margin-bottom:12px">這個範圍還有 ${QZ.locked} 題在完整版。</div>` : ''}
  <div class="stack">${quotaOut || (!isPaid() && QZ.locked) ? `<button class="btn gold" data-act="paywall">解鎖完整版・NT$ ${C.PRICE}</button>` : ''}
  ${QZ.wrongs.length ? `<button class="btn ${quotaOut ? 'sec2' : ''}" data-act="redoWrong">重練這輪答錯的 ${QZ.wrongs.length} 題</button>` : ''}
  <button class="btn sec2" data-act="quitQuiz">回去</button></div>`;
}
Object.assign(ACT, {
  quitQuiz() { const f = QZ ? QZ.from : '#/today'; QZ = null; go(f); },
  tMarks() { LS.set('marks', !LS.get('marks', true)); rerenderQ(); },
  tElem() { LS.set('elem', !LS.get('elem', true)); rerenderQ(); },
  tHw() { LS.set('hw', !hwOn()); rerenderQ(); },
  async hwQ(b) { const k = b.dataset.k; closeSheet(); await startQuiz(`${k.split('-')[0]} 年第 ${k.split('-')[2]} 題`, [k], { from: CUR }); },
  hwPeek(b) { const q = QS[QZ.list[QZ.i]]; showOpts(q, LS.get('marks', true)); b.hidden = true; },
  hwRef(b, e) { e.stopPropagation(); const r = b.dataset.r, [l, n] = r.split('|'), q = QZ && QS[QZ.list[QZ.i]]; const t = (q && q.hw && q.hw.lt && q.hw.lt[r]) || ''; sheet(`<h2 style="margin:6px 0 8px;font-size:21px">${esc(l)} 第 ${esc(n)} 條</h2><div class="card pad" style="white-space:pre-wrap;line-height:1.8;font-size:16px">${esc(t)}</div><p class="foot">條文來源：全國法規資料庫（${esc(META.upd)}）</p>`); },
  async kpGo(b) { const [sid, lid, no] = JSON.parse(b.dataset.kp); if (!lid) { go(`#/s/${sid}`); return; } go(`#/law/${sid}/${lid}`);
    for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 50)); const a = document.querySelector(`#lawv .art[data-art="${CSS.escape(no)}"]`); if (a) { let d = a.closest('details'); while (d) { d.open = true; d = d.parentElement.closest('details'); } a.scrollIntoView({ block: 'center' }); a.click(); return; } } },
  hint(b) { const q = QS[QZ.list[QZ.i]]; const L = q.law.slice(0, 3).map(([l, n]) => `${l.replace('中華民國', '')} §${n}`).join('、'); $('#kpt').innerHTML = `<div class="kpt">考點：<b>${esc(q.c)}</b>${L ? `<br><span class="sub">相關條文：${esc(L)}</span>` : ''}</div>`; b.remove(); },
  next() { QZ.i++; QZ.ans = null; route(); scrollTo(0, 0); },
  redoWrong() { const w = QZ.wrongs.slice(); startQuiz(QZ.title + '・答錯重練', w, { from: QZ.from, keepOrder: true }); },
  toggleWrongBook(b) { const k = QZ.list[QZ.i], r = RECS[k]; if (!r) return; if (r.w > 0 && !r.out && r.b < 3) { r.out = true; b.textContent = '加入錯題本'; toast('已移出錯題本'); } else { r.w = Math.max(1, r.w); r.out = false; r.b = Math.min(r.b, 2); b.textContent = '移出錯題本'; toast('已加入錯題本'); } LS.set('rec', RECS); }
});
function rerenderQ() { const y = scrollY; route().then(() => scrollTo(0, y)); }
AFTER.quiz = () => {
  if (!QZ || QZ.i >= QZ.list.length) return;
  const k = QZ.list[QZ.i], q = QS[k];
  $$('.el').forEach(b => b.onclick = () => {
    const m = QZ.el[+b.dataset.el], box = $('#elBox');
    if (box.dataset.k === b.dataset.el) { box.innerHTML = ''; box.dataset.k = ''; return; }
    box.dataset.k = b.dataset.el;
    const lt = (q.law.find(([l, n]) => l === m.law && n === m.art) || [])[2];
    box.innerHTML = `<div class="eln"><b>✍︎ ${esc(m.tag)}</b>　${esc(m.note)}${lt ? `<div class="ela"><b>${esc(m.law)} 第 ${esc(m.art)} 條</b>\n${esc(lt)}</div>` : ''}<small>提示「看到這個事實要檢查哪個要件」，是否成立仍要依題目判斷。</small></div>`;
  });
  $$('.opt').forEach(b => b.onclick = e => {
    if (e.target.closest('.hwr') || QZ.ans != null) return;
    const j = +b.dataset.j; QZ.ans = j; const acc = accepted(q), ok = acc.includes(j); QZ.done++; if (ok) QZ.ok++; else QZ.wrongs.push(k);
    if (needsQuota(k)) useQuota(k);
    setRec(k, ok);
    try { navigator.vibrate && navigator.vibrate(ok ? 12 : [20, 40, 20]); } catch (e) {}
    $$('.opt').forEach(x => { const jj = +x.dataset.j; x.classList.add(acc.includes(jj) && q.a >= 0 ? 'right' : jj === j ? (ok ? 'right' : 'wrong') : 'dim'); const ox = x.querySelector('.ox'); const t = (q.ox && q.ox[jj]) || (q.dg && q.dg.o && q.dg.o[jj] && q.dg.o[jj].why) || ''; if (t) { ox.textContent = t; ox.hidden = false; } });
    if (hwOn() && q.hw) { showOpts(q, LS.get('marks', true)); const pb = $('#peekBtn'); if (pb) pb.hidden = true; }
    const r = rec(k);
    const cites = q.law.slice(0, 5).map(([l, n, t]) => `<details class="cite"><summary>${esc(l.replace('中華民國', ''))} 第 ${esc(n)} 條</summary><div class="at">${esc(t)}</div></details>`).join('');
    $('#exp').innerHTML = `<div class="verdict ${ok ? 'y' : 'n'}">${ok ? '✓ 答對了' : '✕ 答錯了，正確答案是 ' + acc.map(x => 'ABCD'[x]).join('、')}</div>${q.a < 0 ? '<p class="foot" style="margin-top:-4px">本題考選部公告一律給分。</p>' : q.aa ? `<p class="foot" style="margin-top:-4px">本題考選部更正答案為 ${q.aa.map(x => 'ABCD'[x]).join('或')}，都給分。</p>` : ''}
      ${q.b ? `<div class="card pad exp">${q.c ? `<h3>${esc(q.c)}</h3>` : ''}${bodyHTML(q.b)}</div>` : ''}
      ${q.dg && q.dg.n && q.dg.n.length ? `<div class="sec">當事人關係圖</div><div class="card">${dgHTML(q.dg)}</div>` : ''}
      ${cites ? `<div class="sec">法條原文</div><div class="card" style="margin-bottom:6px">${cites.replace('<details class="cite">', '<details class="cite" style="border-top:0">')}</div>` : ''}
      ${q.ref && q.ref.length ? `<p class="foot">相關大法官解釋／憲法法庭判決：${esc(q.ref.join('、'))}</p>` : ''}
      <p class="foot">熟練度：${BOX_NAME[r.b]}・${r.b ? `${BOX_DAYS[r.b]} 天後再出現` : '這輪稍後與明天會再出現'}</p>`;
    if (!ok && QZ.list.indexOf(k, QZ.i + 1) < 0 && QZ.list.length - QZ.i > 3) QZ.list.splice(Math.min(QZ.list.length, QZ.i + 4), 0, k);
    $('#wbBtn').textContent = r.w > 0 && !r.out && r.b < 3 ? '移出錯題本' : '加入錯題本';
    $('.dock .btn:last-child').textContent = QZ.i + 1 >= QZ.list.length ? '完成' : '下一題';
    $('#dock').classList.add('on');
    setTimeout(() => $('#exp').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  });
};

/* ─────────── 錯題本 ─────────── */
VIEWS.wrong = async () => {
  const ks = wrongKeys();
  if (!ks.length) return `<h1 class="lt">錯題本</h1><div class="empty"><div class="big">📒</div><b>還沒有錯題</b>答錯的題目會自動收進來；連續答對 3 次就會畢業。</div>`;
  await ensure(ks.filter(accessible));
  const by = {}; ks.forEach(k => (by[KEY2S[k]] = by[KEY2S[k]] || []).push(k));
  let h = `<h1 class="lt">錯題本</h1><button class="btn" data-act="practice" data-title="錯題本" data-keys='${esc(JSON.stringify(ks))}'>全部重練（${ks.length} 題）</button><p class="foot">答錯的題目會自動收進來；之後連續答對 3 次就會自動畢業。</p>`;
  for (const s of META.subjects) {
    const L = by[s.id]; if (!L) continue;
    h += `<div class="sec">${esc(s.name)}・${L.length}</div><div class="list">` + L.map(k => { const q = QS[k], r = RECS[k]; return `<button class="row" data-act="practice" data-title="錯題" data-keys='${esc(JSON.stringify([k]))}'><span class="tx"><b>${q ? esc(q.c || q.st.slice(0, 28)) : '（完整版題目）'}</b><small>${k.split('-')[0]} 年第 ${k.split('-')[2]} 題・錯 ${r.w} 次</small></span><span class="rt"><span class="chev"></span></span></button>`; }).join('') + '</div>';
  }
  return h;
};

/* ─────────── 統計 ─────────── */
VIEWS.stats = async () => {
  const L = LS.get('log', {}); let tn = 0, tok = 0; for (const d in L) { tn += L[d].n; tok += L[d].ok; }
  const all = Object.keys(RECS).filter(k => KEY2S[k]), firm = all.filter(k => RECS[k].b >= 3).length;
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * DAY); return { d, v: (L[ymd(d)] || { n: 0 }).n }; });
  const mx = Math.max(10, ...days.map(x => x.v));
  return `<h1 class="lt">統計</h1>
  <div class="grid2"><div class="tile"><div class="k">做過的題目</div><div class="v">${all.length}<small>/ ${META.nq}</small></div></div><div class="tile"><div class="k">穩固</div><div class="v">${firm}<small>題</small></div></div>
  <div class="tile"><div class="k">累計作答</div><div class="v">${tn}<small>次</small></div></div><div class="tile"><div class="k">整體正確率</div><div class="v">${tn ? Math.round(tok / tn * 100) : '–'}<small>${tn ? '%' : ''}</small></div></div></div>
  <div class="sec">最近 14 天作答題數</div><div class="card pad"><div class="bars">${days.map(x => `<div><i class="${x.v ? '' : 'z'}" style="height:${Math.max(2, x.v / mx * 88)}px" title="${x.v}"></i><span>${x.d.getDate()}</span></div>`).join('')}</div></div>
  <div class="sec">各科熟練度</div><div class="list">${META.subjects.map(s => { const st = subjStat(s); return `<button class="row" data-go="#/s/${s.id}"><span class="tx"><b>${esc(s.name)}</b><div class="bar" style="margin:6px 0 4px"><i style="width:${st.firm / s.n * 100}%;background:${SUBJ_COLOR[s.id]}"></i></div><small>穩固 ${st.firm} / ${s.n}・做過 ${st.done}${st.done ? `・最近一次答對 ${Math.round(st.ok / st.done * 100)}%` : ''}</small></span><span class="rt"><span class="chev"></span></span></button>`; }).join('')}</div>
  <p class="foot">「穩固」＝連續答對 3 次以上。紀錄只存在這台裝置。</p>`;
};

/* ─────────── 我的 ─────────── */
VIEWS.me = async () => {
  const paid = isPaid();
  return `<h1 class="lt">我的</h1>
  <div class="list"><div class="row"><span class="ic" style="background:${paid ? 'linear-gradient(135deg,#0A5BD3,#3B2FC9)' : '#8E8E93'}">${paid ? '✓' : '免'}</span><span class="tx"><b>${paid ? '完整版' + (LIC.test ? '（測試授權）' : '') : '免費版'}</b><small>${paid ? `序號末四碼 ${esc(LIC.tail)}・使用至 ${esc((LIC.exp || C.SEASON_END).replace(/-/g, '/'))}` : `憲法全科＋其他科每天 ${C.DAILY_FREE} 題`}</small></span></div>
  ${paid ? '' : `<button class="row" data-act="paywall"><span class="tx"><b style="color:var(--acc)">解鎖完整版</b><small>NT$ ${C.PRICE} 一次付清・${esc(C.SEASON)}</small></span><span class="rt"><span class="chev"></span></span></button><button class="row" data-act="license"><span class="tx"><b style="color:var(--acc)">輸入序號</b></span><span class="rt"><span class="chev"></span></span></button>`}</div>
  <div class="sec">練習設定</div><div class="list">
   <button class="row" data-act="setHw"><span class="tx"><b>✍︎ 學霸手寫筆記</b><small>紅筆直接畫在題目、選項、條文上：關鍵事實畫線、選項打 ✓✗ 並寫一行更正＋條號（＊＝詳解與條文沒直接寫到、依通說補充）</small></span><span class="rt">${hwOn() ? '開' : '關'}</span></button>
   <button class="row" data-act="setMarks"><span class="tx"><b>審題標記</b><small>題目裡的「錯誤、不得、僅、除外」標紅，當事人標藍</small></span><span class="rt">${LS.get('marks', true) ? '開' : '關'}</span></button>
   <button class="row" data-act="${paid ? 'setElem' : 'paywall'}"><span class="tx"><b>要件筆記 ${paid ? '' : ICON.lock}</b><small>在題目的關鍵事實下方標出要檢查的要件與條號</small></span><span class="rt">${paid ? (LS.get('elem', true) ? '開' : '關') : ''}</span></button></div>
  <div class="sec">資料</div><div class="list">
   <button class="row" data-act="exportData"><span class="tx"><b>匯出學習紀錄</b><small>換手機時備份用（JSON 檔）</small></span><span class="rt"><span class="chev"></span></span></button>
   <label class="row" style="cursor:pointer"><span class="tx"><b>匯入學習紀錄</b></span><span class="rt"><span class="chev"></span></span><input type="file" accept="application/json,.json" id="impF" hidden></label>
   <button class="row" data-act="resetData"><span class="tx"><b style="color:var(--red)">清除學習紀錄</b></span></button></div>
  <div class="sec">關於</div><div class="list">
   <button class="row" data-go="#/about/welcome"><span class="tx"><b>認識一試通</b><small>功能、免費與完整版、價格</small></span><span class="rt"><span class="chev"></span></span></button>
   <button class="row" data-go="#/legal/disclaimer"><span class="tx"><b>免責聲明</b></span><span class="rt"><span class="chev"></span></span></button>
   <button class="row" data-go="#/legal/privacy"><span class="tx"><b>隱私權說明</b></span><span class="rt"><span class="chev"></span></span></button>
   <button class="row" data-go="#/legal/sources"><span class="tx"><b>資料來源與授權</b></span><span class="rt"><span class="chev"></span></span></button>
   <button class="row" data-go="#/legal/install"><span class="tx"><b>加到 iPhone 主畫面</b><small>像 App 一樣開啟、可離線使用</small></span><span class="rt"><span class="chev"></span></span></button></div>
  ${paid ? `<div class="list" style="margin-top:22px"><button class="row" data-act="logout"><span class="tx"><b style="color:var(--red)">在這台裝置移除授權</b></span></button></div>` : ''}
  <p class="foot" style="text-align:center;margin-top:22px">一試通・題庫版本 ${esc(META.ver)}・法規資料庫 ${esc(META.upd)}</p>`;
};
AFTER.me = () => { const f = $('#impF'); if (f) f.onchange = async () => { try { const j = JSON.parse(await f.files[0].text()); if (j.app !== 'yishi' || typeof j.rec !== 'object') throw 0; if (!confirm(`匯入 ${Object.keys(j.rec).length} 題的紀錄？會覆蓋這台裝置目前的紀錄。`)) return; RECS = j.rec; LS.set('rec', RECS); LS.set('log', j.log || {}); toast('已匯入'); route(); } catch (e) { toast('無法匯入：請選一試通「匯出學習紀錄」存下的 JSON 檔'); } }; };
Object.assign(ACT, {
  setHw() { LS.set('hw', !hwOn()); route(); },
  setMarks() { LS.set('marks', !LS.get('marks', true)); route(); },
  setElem() { LS.set('elem', !LS.get('elem', true)); route(); },
  exportData() { const b = new Blob([JSON.stringify({ app: 'yishi', at: new Date().toISOString(), rec: RECS, log: LS.get('log', {}) })], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `一試通學習紀錄-${ymd()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); },
  resetData() { if (confirm('確定清除這台裝置上的所有作答紀錄？無法復原。')) { RECS = {}; ['rec', 'log', 'daily', 'quota', 'lastSubj'].forEach(LS.del); toast('已清除'); route(); } },
  async logout() { if (confirm('在這台裝置移除完整版授權？之後可再輸入序號恢復（仍計入裝置數）。')) { await IDB.del('lic'); LIC = { key: null }; for (const k in PAID) delete PAID[k]; location.reload(); } }
});

/* ─────────── 認識一試通（落地頁）─────────── */
VIEWS.about = async () => {
  const cnt = META.subjects.reduce((a, s) => a + s.n, 0);
  const row = (a, f, p) => `<tr><td>${a}</td><td>${f}</td><td>${p}</td></tr>`, Y = '<span class="cy">✓</span>', N = '<span class="cn">—</span>';
  return nav('認識一試通', { back: '返回' }) + `<div class="hero"><img src="icon180.png" alt="一試通"><h1>一試通</h1><p>司律一試考古題，刷到會。<br>${cnt.toLocaleString()} 題真題・白話詳解・法條知識地圖・自動排複習</p></div>
  <div class="stack" style="margin:20px 0 6px"><button class="btn" data-act="startFree">免費開始：憲法 180 題</button>${isPaid() ? '' : '<button class="btn sec2" data-act="paywall">看完整版</button>'}</div>
  <div class="sec">為什麼用一試通</div><div class="card pad"><ul class="feat">
   <li><span class="ck">1</span><span><b>考古題就是最好的老師</b><br><span class="sub">107–115 年司法官／律師第一試全部 ${cnt.toLocaleString()} 題，依 15 科分好。</span></span></li>
   <li><span class="ck">2</span><span><b>每題都看得懂</b><br><span class="sub">白話詳解告訴你答案的法條依據，逐選項說明其他選項錯在哪；有當事人的題目附關係圖。</span></span></li>
   <li><span class="ck">3</span><span><b>知道哪裡最常考</b><br><span class="sub">依全國法規資料庫的編章節排出知識地圖，每一章考過幾題一目了然，點進去就練。</span></span></li>
   <li><span class="ck">4</span><span><b>忘記之前就複習</b><br><span class="sub">答錯的隔天回來、答對的 1、3、7、16、35 天後再出現；錯題本自動整理。</span></span></li>
   <li><span class="ck">5</span><span><b>不用註冊、不收集資料</b><br><span class="sub">打開就能用，作答紀錄只存在你的手機，可離線使用。</span></span></li></ul></div>
  <div class="sec">免費版與完整版</div><div class="card"><table class="cmp"><tr><th></th><th>免費</th><th>完整版</th></tr>
   ${row('憲法 180 題（9 年全部）', Y, Y)}${row('其他 14 科', `每天 ${C.DAILY_FREE} 題<br><small class="sub">109 年試閱題</small>`, '全部 2,520 題')}${row('白話詳解・逐選項說明・關係圖', Y, Y)}${row('法條原文', Y, Y)}${row('法條知識地圖逐章練習', '憲法', '全部科目')}${row('要件筆記', N, Y)}${row('間隔重複・錯題本・統計', Y, Y)}</table></div>
  <div class="card pad" style="margin-top:14px;text-align:center"><div class="sub">完整版</div><div class="price">NT$ ${C.PRICE}</div><div class="sub">一次付清・${esc(C.SEASON)}（使用至 ${esc(C.SEASON_END.replace(/-/g, '/'))}）・不自動續訂<br>約等於一本考古題書的價格，用到考完</div></div>
  <div class="sec">常見問題</div><div class="card pad prose">
   <h3 style="margin-top:0">題目和答案從哪裡來？</h3><p>題目與公告答案來自考選部公開的 107–115 年試題（107、108、115 年由考選部試題 PDF 逐題解析、答案依標準答案及更正答案）；法條原文來自法務部全國法規資料庫（版本 ${esc(META.upd)}）。詳解、選項說明、關係圖與要件筆記由一試通自行撰寫。</p>
   <h3>可以在幾台裝置使用？</h3><p>一組序號可用 ${C.MAX_DEVICES} 台裝置。iPhone 上 Safari 和「加到主畫面」的 App 儲存空間分開，各算一台。</p>
   <h3>換手機紀錄會不見嗎？</h3><p>在「我的 › 匯出學習紀錄」備份，新手機再匯入即可。</p>
   <h3>可以退款嗎？</h3><p>建議先用免費版確認適合你。完整版屬於非以有形媒介提供之數位內容，於你輸入序號解鎖後即提供完成；如有無法使用等問題，請透過 Gumroad 收據聯絡我們處理。</p></div>
  <p class="foot">一試通不是法律意見，也不保證考試結果，詳見<a href="#/legal/disclaimer">免責聲明</a>。</p>`;
};
ACT.startFree = () => { LS.set('seen', 1); go('#/s/con'); };

/* ─────────── 法律頁 ─────────── */
VIEWS.legal = async (p) => {
  const T = {
    disclaimer: ['免責聲明', `<p>一試通是司法官／律師第一試的考古題練習工具，<b>不是法律意見</b>，也不構成任何律師與當事人關係。遇到實際法律問題，請諮詢執業律師。</p>
      <h3>試題</h3><p>題目與公告答案取自考選部公開之 107–115 年「公務人員特種考試司法官考試第一試／專門職業及技術人員高等考試律師考試第一試」試題。依著作權法第 9 條第 1 項第 5 款，依法令舉行之各類考試試題不得為著作權之標的。一試通與考選部無任何關係，亦非其授權或背書。</p>
      <h3>法條</h3><p>法條原文與編章節架構取自法務部「全國法規資料庫」開放資料（資料庫版本 ${esc(META.upd)}；各法規修正日期標示於知識地圖）。法令可能於該日後修正，作答前請以全國法規資料庫最新公告為準。部分歷屆題目係依出題當時法令命題，可能與現行法不同。</p>
      <h3>詳解與筆記</h3><p>詳解、逐選項說明、關係圖、知識地圖分類與要件筆記由一試通自行撰寫，力求正確但可能有疏漏；如與考選部公告答案或現行法不一致，以官方公告與現行法為準。發現錯誤歡迎透過 Gumroad 聯絡我們更正。</p>
      <h3>考試日期</h3><p>倒數日期依考選部公告之 116 年考試日程（${esc(META.exam.srcNote)}），實際日期以考選部最新公告為準。</p>
      <h3>不保證結果</h3><p>使用一試通不保證任何考試成績或錄取結果。</p>`],
    privacy: ['隱私權說明', `<p><b>一試通不需要註冊，不收集你的姓名、信箱或作答內容。</b></p>
      <ul><li>作答紀錄、熟練度、錯題本、設定都只存在你這台裝置的瀏覽器儲存空間（localStorage／IndexedDB），不會上傳到任何伺服器。</li>
      <li>解鎖完整版時，App 會把「序號」與一組隨機產生的「裝置代號」送到我們的驗證服務（Google Apps Script），再由驗證服務向 Gumroad 確認序號是否有效。驗證服務只保存序號的雜湊值與已綁定的裝置代號，用來限制裝置數。</li>
      <li>付款由 Gumroad 處理，我們不會接觸你的信用卡資料；Gumroad 會依其隱私權政策處理你的購買資訊（含 email）。</li>
      <li>網站由 GitHub Pages 提供，GitHub 可能依其政策記錄一般連線資訊（如 IP）。一試通本身沒有放任何廣告或分析追蹤程式。</li>
      <li>清除瀏覽器資料或在「我的」按「清除學習紀錄」會刪除本機紀錄；建議先匯出備份。</li></ul>`],
    sources: ['資料來源與授權', `<ul><li><b>考古題與公告答案</b>：考選部 107–115 年司法官／律師第一試試題（著作權法第 9 條第 1 項第 5 款，不得為著作權之標的）。</li>
      <li><b>法條原文、編章節架構</b>：法務部全國法規資料庫開放資料，版本 ${esc(META.upd)}（法律、命令依著作權法第 9 條第 1 項第 1 款不得為著作權之標的）。</li>
      <li><b>詳解、逐選項說明、當事人關係圖、引用條號對應、知識地圖分類、要件筆記</b>：一試通自行撰寫，著作權屬一試通，請勿轉載販售。</li>
      <li><b>考試日期</b>：<a href="${esc(META.exam.src)}" target="_blank" rel="noopener">考選部考試資訊</a>（${esc(META.exam.srcNote)}）。</li></ul>
      <p class="sub">一試通不含任何補習班講義、教科書或其他出版品內容。</p>`],
    install: ['加到 iPhone 主畫面', `<ol style="padding-left:20px"><li>用 <b>Safari</b> 打開這個網頁。</li><li>點下方的「分享」按鈕（方框加向上箭頭）。</li><li>選「加入主畫面」，再按「新增」。</li></ol>
      <p>之後從主畫面的「一試通」圖示開啟，就像 App 一樣全螢幕，題目下載過後也能離線練習。</p>
      <p class="sub">注意：主畫面 App 和 Safari 的儲存空間是分開的。如果你已購買完整版，在主畫面 App 裡要再輸入一次序號（計入 ${C.MAX_DEVICES} 台裝置之一）；作答紀錄可用「匯出／匯入學習紀錄」搬過去。</p>`]
  }[p] || ['', ''];
  return nav(T[0], { back: '我的' }) + `<h1 class="lt" style="margin-top:14px;font-size:28px">${T[0]}</h1><div class="card pad prose">${T[1]}</div>`;
};

/* ─────────── 啟動 ─────────── */
(async function boot() {
  try {
    META = await getJSON('data/meta.json', { cache: 'no-cache' });
  } catch (e) {
    $('#view').innerHTML = '<div class="empty"><div class="big">📶</div><b>需要網路</b>第一次開啟需要連上網路下載題庫索引。<br><br><button class="btn sec2" onclick="location.reload()">重試</button></div>'; return;
  }
  META.subjects.forEach(s => { SUB[s.id] = s; s.keys.forEach(k => KEY2S[k] = s.id); });
  await loadLicense();
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
