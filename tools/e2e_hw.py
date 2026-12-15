"""學霸手寫筆記 端到端測試＋截圖（Chromium 390×844）。
免費：憲法題目畫線、偷看批改、作答後 ✓✗＋更正、憲法條文筆記；
完整版（測試序號，經本機 gas_local）：每科抽題截圖、條文筆記、深色模式、關閉開關。
用法：python tools/e2e_hw.py http://localhost:18976 http://localhost:18977"""
import sys, os, re, json, random
from playwright.sync_api import sync_playwright
APP = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:18976'
GAS = sys.argv[2] if len(sys.argv) > 2 else 'http://localhost:18977'
OUT = os.environ.get('OUT', '/private/tmp/claude-501/s/948228866816/scratchpad/notes')
PER = int(os.environ.get('PER', '2'))
TEST_LIC = open(os.path.expanduser('~/Library/Yishi/test-license.txt')).read().strip()
os.makedirs(OUT, exist_ok=True)
errors, fails = [], []
def check(cond, msg):
    print(('  ✓ ' if cond else '  ✗ ') + msg)
    if not cond: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='zh-TW', timezone_id='Asia/Taipei')
    import urllib.request
    def fwd(route):
        req = route.request
        if req.method != 'POST': return route.fulfill(status=405, body='')
        r = urllib.request.urlopen(urllib.request.Request(GAS, data=req.post_data.encode(), method='POST'))
        route.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}, body=r.read())
    ctx.route(re.compile(r'https://script\.google\.com/.*'), fwd)
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    def shot(name, full=False):
        pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(700); pg.screenshot(path=f'{OUT}/{name}.png', full_page=full)
    def quiz(keys):
        pg.evaluate(f"startQuiz('測試', {json.dumps(keys, ensure_ascii=False)}, {{keepOrder: true}})"); pg.wait_for_selector('.opt'); pg.wait_for_timeout(300)
    def one(k, tag, peek=False):
        quiz([k]); q = pg.evaluate("QS[QZ.list[QZ.i]]")
        check(pg.locator('.stem .hwu').count() > 0, f'{k} 題幹有手寫畫線')
        shot(f'{tag}-1stem')
        if peek:
            pg.locator('#peekBtn').click(); pg.wait_for_timeout(300)
            check(pg.locator('.opt .hwv').count() == 4, f'{k} 偷看批改：四個選項都有 ✓✗')
            shot(f'{tag}-2peek', True)
        acc = q.get('aa') or ([q['a']] if q['a'] >= 0 else [0])
        pg.locator('.opt').nth(acc[0]).click(); pg.wait_for_selector('.verdict')
        check(pg.locator('.opt .hwv').count() == 4 and pg.locator('.opt .hwf').count() == 4, f'{k} 作答後四個選項都有紅筆更正')
        pg.locator('.opts').scroll_into_view_if_needed(); shot(f'{tag}-3answered', True)
    print('免費版')
    pg.goto(APP + '/#/today'); pg.wait_for_selector('#tabs button'); pg.wait_for_timeout(800)
    pg.evaluate("loadFree()")
    one('112-公法組-5', 'con-112-5', peek=True)
    one('110-公法組-3', 'con-110-3')
    # 憲法條文筆記（免費）
    con = pg.evaluate("META.subjects.find(s=>s.id=='con').laws[0].id")
    pg.goto(f'{APP}/#/law/con/{con}'); pg.wait_for_selector('.tree'); pg.wait_for_timeout(400)
    check(pg.locator('.hwtag').count() > 0, '憲法條文樹標出有筆記的條文')
    pg.locator('.tree details summary').first.click(); pg.wait_for_timeout(300)
    pg.locator('.art:has(.hwtag) >> visible=true').first.click(); pg.wait_for_selector('#sheet.show'); pg.wait_for_timeout(500)
    check(pg.locator('#sheet .hwh').count() > 0 and pg.locator('#sheet .margin').count() == 1, '憲法條文：螢光筆＋旁註')
    shot('law-con-article')
    pg.evaluate('closeSheet()')
    # 付費科目的免費試閱題（109 年）也有筆記
    one('109-民事組-4', 'civ-free-109-4')
    # 解鎖
    print('解鎖')
    pg.goto(APP + '/#/me'); pg.wait_for_selector('h1'); pg.evaluate('licenseSheet()'); pg.wait_for_selector('#licIn')
    pg.fill('#licIn', TEST_LIC); pg.locator('#licGo').click(); pg.wait_for_selector('#licMsg.ok', timeout=20000); pg.wait_for_timeout(1200)
    check(pg.evaluate('isPaid()'), '測試序號解鎖')
    meta = pg.evaluate('META.subjects.map(s=>[s.id,s.keys])')
    random.seed(7)
    for sid, keys in meta:
        for k in random.sample(keys, PER):
            one(k, f'{sid}-{k}')
    # 指定的勘誤題
    for k in ['111-商事組-34', '109-刑事組-20', '110-刑事組-34', '111-民事組-13']:
        one(k, f'errata-{k}')
    # 條文筆記（付費，加密）
    for sid in ['cri', 'civ', 'cvp', 'neg']:
        s = pg.evaluate(f"META.subjects.find(s=>s.id=='{sid}').laws.filter(l=>l.n)[0].id")
        pg.goto(f'{APP}/#/law/{sid}/{s}'); pg.wait_for_selector('.tree'); pg.wait_for_timeout(400)
        arts = pg.locator('.art:has(.hwtag)')
        pg.evaluate("document.querySelectorAll('.tree details').forEach(d=>d.open=true)"); pg.wait_for_timeout(200)
        n = arts.count(); idx = [0, n // 2, n - 1]
        for j, i in enumerate(idx):
            arts.nth(i).scroll_into_view_if_needed(); arts.nth(i).click(); pg.wait_for_selector('#sheet.show'); pg.wait_for_timeout(600)
            check(pg.locator('#sheet .margin').count() == 1 or pg.locator('#sheet .hwh').count() > 0, f'{sid} 條文筆記 #{i}')
            pg.screenshot(path=f'{OUT}/law-{sid}-{j}.png'); pg.evaluate('closeSheet()'); pg.wait_for_timeout(350)
    # 陷阱連結 → 題目
    pg.goto(f'{APP}/#/law/cri/' + pg.evaluate("META.subjects.find(s=>s.id=='cri').laws[0].id")); pg.wait_for_selector('.tree')
    pg.evaluate("document.querySelectorAll('.tree details').forEach(d=>d.open=true)")
    pg.locator('.art[data-art="27"]').click(); pg.wait_for_selector('#sheet .hwq'); pg.locator('#sheet .hwq').first.click(); pg.wait_for_selector('.opt')
    check(pg.locator('.stem').count() == 1, '條文陷阱連結可直接開題')
    # 深色
    pg.emulate_media(color_scheme='dark'); one('112-刑事組-5', 'dark-112-刑事組-5'); pg.emulate_media(color_scheme='light')
    # 關閉
    quiz(['112-刑事組-5']); pg.locator('[data-act=tHw]').click(); pg.wait_for_timeout(500)
    check(pg.locator('.stem .hwu').count() == 0, '關掉手寫筆記後題幹沒有畫線'); shot('off')
    pg.locator('[data-act=tHw]').click(); pg.wait_for_timeout(300)
    b.close()
print('\nconsole/page errors:', len(errors))
for e in errors[:20]: print('  ', e)
print('失敗:', len(fails), fails)
sys.exit(1 if fails or errors else 0)
