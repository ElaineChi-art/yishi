"""把機密寫進 GAS「指令碼屬性」並做冒煙測試（要先在 Apps Script 編輯器執行一次 authorize 授權）。
用法：python3 tools/gas_setup.py [GUMROAD_PRODUCT_ID]
鑰匙從 ~/Library/Yishi 讀取，不會印出。"""
import json, sys, os, hashlib, hmac, base64, urllib.request
H = os.path.expanduser('~/Library/Yishi')
rd = lambda f: open(os.path.join(H, f)).read().strip()
URL = open(os.path.join(os.path.dirname(__file__), '..', 'gas', '.url')).read().strip()
SECRET, KEY, TEST = rd('admin-secret.txt'), rd('content-key.b64'), rd('test-license.txt')
def post(o):
    r = urllib.request.urlopen(urllib.request.Request(URL, data=json.dumps(o).encode(), headers={'Content-Type': 'text/plain'}), timeout=60)
    t = r.read().decode()
    try: return json.loads(t)
    except Exception: sys.exit('驗證服務回傳的不是 JSON（多半是還沒授權）：請先在 Apps Script 編輯器執行 authorize')
props = {'CONTENT_KEY': KEY, 'KID': hmac.new(base64.b64decode(KEY), b'yishi-kid', 'sha256').hexdigest()[:12],
         'TEST_HASHES': hashlib.sha256(TEST.encode()).hexdigest(), 'SEASON_END': '2027-08-31', 'MAX_DEVICES': '3'}
if len(sys.argv) > 1: props['GUMROAD_PRODUCT_ID'] = sys.argv[1]
for k, v in props.items():
    r = post({'a': 'admin', 'secret': SECRET, 'op': 'set', 'name': k, 'value': v}); print('set', k, 'ok' if r.get('ok') else r)
print('屬性：', post({'a': 'admin', 'secret': SECRET, 'op': 'names'}))
r = post({'a': 'verify', 'key': TEST, 'dev': 'setup-smoke-test'}); print('測試序號：', 'ok' if r.get('ok') and r.get('k') else r)
r = post({'a': 'verify', 'key': 'ABCDEF12-34567890-ABCDEF12-34567890', 'dev': 'setup-smoke-test'}); print('假序號（應被拒）：', r.get('err'))
