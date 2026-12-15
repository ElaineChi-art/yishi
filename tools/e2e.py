"""一試通 端到端測試（Chromium 390×844）：免費流程 → 額度用完 → 付費牆 → 錯誤序號 → 測試序號解鎖 → 付費功能 → 重新整理後授權仍在。
驗證請求導到本機跑的真 gas/Code.js（tools/gas_local.mjs）。截圖存到 OUT。
用法：python tools/e2e.py http://localhost:18976 http://localhost:18977"""
import sys, os, json, re, time
from playwright.sync_api import sync_playwright
APP = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:18976'
GAS = sys.argv[2] if len(sys.argv) > 2 else 'http://localhost:18977'
OUT = os.environ.get('OUT', '/private/tmp/claude-501/s/948228866816/scratchpad/yishi')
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
    n = [0]
    def shot(name, full=False):
        n[0] += 1; pg.wait_for_timeout(350); pg.screenshot(path=f'{OUT}/{n[0]:02d}-{name}.png', full_page=full)
    def tap(sel, **kw): pg.locator(sel, **kw).first.click(); pg.wait_for_timeout(300)

    print('免費版')
    pg.goto(APP + '/'); pg.wait_for_selector('.hero', timeout=15000)
    check('about/welcome' in pg.url, '第一次開啟顯示介紹頁')
    shot('welcome', True)
    tap('[data-act=startFree]'); pg.wait_for_selector('.seg')
    check('#/s/con' in pg.url, '免費開始 → 憲法')
    shot('con-map')
    tap('[data-go="#/s/con/year"]'); shot('con-years')
    tap('[data-go="#/s/con/map"]'); tap('.row[data-go^="#/law/con/"]'); pg.wait_for_selector('.tree')
    shot('law-tree')
    pg.locator('.tree summary .nm').first.click(); pg.wait_for_timeout(300); shot('law-tree-open'); tap('.tree .art >> visible=true'); pg.wait_for_selector('#artGo'); shot('article-sheet')
    tap('#artGo'); pg.wait_for_selector('.opt')
    shot('quiz')
    # 答錯一題
    q = pg.evaluate("QS[QZ.list[QZ.i]]")
    wrong = (q['a'] + 1) % 4
    pg.locator('.opt').nth(wrong).click(); pg.wait_for_selector('.verdict')
    check(pg.locator('.verdict.n').count() == 1, '答錯顯示紅色結果')
    check(pg.locator('.exp .ln').count() > 0, '有詳解')
    shot('quiz-answered', True)
    tap('.dock .btn:last-child')
    # 回今日
    pg.goto(APP + '/#/subjects'); pg.wait_for_selector('.ring'); shot('subjects', True)
    tap('[data-go="#/s/civ"]'); pg.wait_for_selector('.seg'); shot('civ-locked')
    check(pg.locator('.kpt').count() == 1, '鎖住的科目有試閱說明')
    # 練 109 免費題直到額度用完
    tap('[data-act=subjPractice][data-mode=srs]'); pg.wait_for_selector('.opt')
    done = 0
    for i in range(12):
        if pg.locator('.opt').count() == 0: break
        a = pg.evaluate("QS[QZ.list[QZ.i]].a"); pg.locator('.opt').nth(a).click(); pg.wait_for_selector('.verdict'); done += 1
        pg.locator('.dock .btn:last-child').click(); pg.wait_for_timeout(250)
    check(done == 10, f'免費額度：做了 {done} 題後停止（應為 10）')
    shot('quota-out')
    tap('[data-act=paywall]'); pg.wait_for_selector('#sheet.show'); shot('paywall', True)
    tap('[data-act=license]'); pg.wait_for_selector('#licIn')
    pg.fill('#licIn', 'ABCDEF12-34567890-ABCDEF12-34567890'); tap('#licGo')
    pg.wait_for_selector('#licMsg.err', timeout=20000)
    check('查無' in pg.inner_text('#licMsg'), '錯誤序號被拒（真的問過 Gumroad）')
    shot('license-invalid')
    # 改 localStorage 想偷開：沒有鑰匙解不開
    pg.evaluate("localStorage.setItem('yi_paid','true')")
    r = pg.evaluate("fetch(V('s_civ.enc')).then(r=>r.arrayBuffer()).then(b=>crypto.subtle.importKey('raw',new Uint8Array(32),'AES-GCM',false,['decrypt']).then(k=>decrypt(b,'s_civ.enc',k))).then(()=>'decrypted',e=>'blocked')")
    check(r == 'blocked', '沒有正確鑰匙無法解開付費題庫')
    print('解鎖')
    pg.fill('#licIn', TEST_LIC.lower()); tap('#licGo')
    pg.wait_for_selector('#licMsg.ok', timeout=20000); pg.wait_for_timeout(1200)
    check(pg.evaluate('isPaid()'), '測試序號解鎖成功')
    pg.goto(APP + '/#/today'); pg.wait_for_selector('.cd'); shot('today-paid')
    pg.goto(APP + '/#/subjects'); pg.wait_for_selector('.ring'); shot('subjects-paid')
    tap('[data-go="#/s/cri"]'); pg.wait_for_selector('.seg'); shot('cri-map')
    tap('.row[data-go^="#/law/cri/"]'); pg.wait_for_selector('.tree'); shot('cri-tree')
    pg.locator('.tree .drill').first.click(); pg.wait_for_selector('.opt', timeout=15000)
    pg.evaluate("LS.set('hw', false)")   # 要件筆記只在手寫筆記關閉時出現（手寫筆記另有 e2e_hw.py）
    # 找有要件筆記的題目
    for i in range(20):
        if pg.locator('.stem .el').count(): break
        a = pg.evaluate("QS[QZ.list[QZ.i]].a"); pg.locator('.opt').nth(a).click(); pg.wait_for_selector('.verdict'); pg.locator('.dock .btn:last-child').click(); pg.wait_for_timeout(250)
    check(pg.locator('.stem .el').count() > 0, '刑法題目出現要件筆記標記')
    shot('quiz-elem')
    pg.locator('.stem .el').first.click(); pg.wait_for_selector('.eln'); shot('quiz-elem-open')
    a = pg.evaluate("QS[QZ.list[QZ.i]].a"); pg.locator('.opt').nth(a).click(); pg.wait_for_selector('.verdict'); shot('quiz-paid-answered', True)
    pg.evaluate("LS.set('hw', true)")
    tap('[data-act=quitQuiz]')
    pg.goto(APP + '/#/s/eth'); pg.wait_for_selector('.seg'); shot('eth-topics')
    pg.goto(APP + '/#/wrong'); pg.wait_for_selector('h1'); shot('wrong', True)
    pg.goto(APP + '/#/stats'); pg.wait_for_selector('.bars'); shot('stats', True)
    pg.goto(APP + '/#/me'); pg.wait_for_selector('h1'); shot('me-paid', True)
    for lp in ('disclaimer', 'privacy', 'sources', 'install'):
        pg.goto(APP + '/#/legal/' + lp); pg.wait_for_selector('.prose'); shot('legal-' + lp, True)
    print('重新整理後')
    pg.goto(APP + '/#/today'); pg.reload(); pg.wait_for_selector('.cd'); pg.wait_for_timeout(500)
    check(pg.evaluate('isPaid()'), '重新整理後授權仍在（IndexedDB 不可匯出鑰匙）')
    ex = pg.evaluate("IDB.get('lic').then(r=>r.key.extractable)")
    check(ex is False, '存在本機的鑰匙不可匯出')
    # 深色模式
    pg.emulate_media(color_scheme='dark'); pg.goto(APP + '/#/today'); pg.wait_for_selector('.cd'); shot('today-dark')
    pg.goto(APP + '/#/s/civ'); pg.wait_for_selector('.seg'); tap('[data-act=subjPractice][data-mode=rand]'); pg.wait_for_selector('.opt')
    pg.locator('.opt').nth(0).click(); pg.wait_for_selector('.verdict'); shot('quiz-dark', True)
    pg.emulate_media(color_scheme='light')
    # 移除授權
    pg.goto(APP + '/#/me'); pg.wait_for_selector('[data-act=logout]')
    pg.once('dialog', lambda d: d.accept()); pg.locator('[data-act=logout]').click(); pg.wait_for_timeout(1500)
    check(not pg.evaluate('isPaid()'), '移除授權後回到免費版')
    b.close()

print('\nconsole/page errors:', len(errors))
for e in errors: print('  ', e)
print('失敗:', len(fails), fails)
sys.exit(1 if fails or errors else 0)
