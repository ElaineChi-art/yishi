"""一試通 資料建置。
來源（全部可合法販售，見 DATA_AUDIT.md）：
  - 考古題：~/Projects/labs-automation/judicial/data.js（考選部 107–115 年司律一試試題；著作權法第 9 條第 1 項第 5 款不得為著作權標的）
  - 詳解／關係圖：同資料夾 notes.js、diagrams.js（我們自己撰寫）
  - 引用條號：laws.js 的 QARTS/QREF（我們自己整理的對應表）
  - 法條原文與架構：全國法規資料庫 ChLaw.json（著作權法第 9 條第 1 項第 1 款）
  - 要件筆記：kaoshi/docs/elem.js（我們自己撰寫的「事實→要件」規則）
不得使用：mm.json/mm.enc（書的心智圖）、sh.json（老師書的審題庫）、任何講義／書本文字。
輸出 docs/data/：meta.json、law_<id>.json（公開法條）、free.json（免費題）、s_<科>.enc、elem.enc、check.enc（付費，AES-256-GCM）
"""
import json, re, os, subprocess, hashlib, hmac, gzip, base64, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
J = os.path.expanduser('~/Projects/labs-automation/judicial')
ELEM = os.path.expanduser('~/Projects/kaoshi/docs/elem.js')
KEYF = os.path.expanduser('~/Library/Yishi/content-key.b64')
OUT = os.path.join(ROOT, 'docs', 'data')
os.makedirs(OUT, exist_ok=True)

def loadjs(fn, var):
    out = subprocess.check_output(['node', '-e', f'global.window={{}};require("{J}/{fn}");process.stdout.write(JSON.stringify(window.{var}))'])
    return json.loads(out)

sys.path.insert(0, os.path.expanduser('~/Projects/yishi-content/hw/tools'))
from export import load_hw          # 勘誤（以考選部原卷/公告答案為準）＋學霸手寫筆記（我們自己撰寫，見 DATA_AUDIT.md）
H = load_hw()
Q = loadjs('data.js', 'QUESTIONS'); QA = loadjs('laws.js', 'QARTS'); QR = loadjs('laws.js', 'QREF')
N = loadjs('notes.js', 'NOTES'); D = loadjs('diagrams.js', 'DIAG')
# 新增年度（107、108、115）：考選部原卷（src/moex，由考選部 PDF 解析）＋我們自撰詳解（src/notes），見 DATA_AUDIT.md
sys.path.insert(0, os.path.expanduser('~/Projects/yishi-content/src/tools'))
from extra import load_extra
_X = load_extra(); Q = Q + _X['Q']; QA = {**QA, **_X['QA']}; QR = {**QR, **_X['QR']}; N = {**N, **_X['N']}
YEARS = sorted({q['year'] for q in Q})
CH = json.load(open(os.path.join(ROOT, 'build', 'ChLaw.json'), encoding='utf-8-sig'))
LAWDB = {l['LawName']: l for l in CH['Laws']}
ALIAS = {'刑法': '中華民國刑法'}

# 科目：id、名稱、所屬卷別、題號範圍、對應法典（依考選部一試命題範圍與歷年題號排列，build 時印出邊界題目人工核對）
SUBJ = [
    ('con', '憲法', '公法組', 1, 20, ['中華民國憲法', '中華民國憲法增修條文', '憲法訴訟法']),
    ('adm', '行政法', '公法組', 21, 55, ['行政程序法', '行政罰法', '訴願法', '行政訴訟法', '國家賠償法', '行政執行法', '地方制度法', '公務員懲戒法', '政府資訊公開法']),
    ('pil', '國際公法', '公法組', 56, 65, []),
    ('pvl', '國際私法', '公法組', 66, 75, ['涉外民事法律適用法']),
    ('cri', '刑法', '刑事組', 1, 35, ['中華民國刑法', '貪污治罪條例']),
    ('crp', '刑事訴訟法', '刑事組', 36, 60, ['刑事訴訟法', '國民法官法']),
    ('eth', '法律倫理', '刑事組', 61, 75, ['律師法', '法官法', '法院組織法', '公證法']),
    ('civ', '民法', '民事組', 1, 50, ['民法']),
    ('cvp', '民事訴訟法', '民事組', 51, 80, ['民事訴訟法', '家事事件法']),
    ('cor', '公司法', '商事組', 1, 15, ['公司法', '企業併購法']),
    ('ins', '保險法', '商事組', 16, 25, ['保險法']),
    ('neg', '票據法', '商事組', 26, 35, ['票據法']),
    ('sec', '證券交易法', '商事組', 36, 45, ['證券交易法']),
    ('enf', '強制執行法', '商事組', 46, 55, ['強制執行法']),
    ('eng', '法學英文', '商事組', 56, 70, []),
]
FREE_SUBJ = 'con'      # 免費完整科目
FREE_YEAR = 109        # 其他科目的免費試閱題（每日 10 題從這裡出）

def subj_of(q):
    for sid, _, sec, lo, hi, _ in SUBJ:
        if q['section'] == sec and lo <= q['num'] <= hi: return sid
    raise ValueError(q)

qkey = lambda q: f"{q['year']}-{q['section']}-{q['num']}"

# 詳解第一行「⚖️ 法條」補對應（QARTS 沒有對應時才用，例如國際私法）
SHORT = {'涉外民事法律適用法': '涉外民事法律適用法', '涉民法': '涉外民事法律適用法', '律師法': '律師法', '法官法': '法官法', '法院組織法': '法院組織法', '公證法': '公證法'}
def supl(body):
    line = next((l for l in (body or '').split('\n') if l.startswith('⚖️')), '')
    names = sorted(SHORT, key=len, reverse=True); out = []
    ms = list(re.finditer('|'.join(names), line))
    for i, m in enumerate(ms):
        seg = line[m.end(): ms[i + 1].start() if i + 1 < len(ms) else len(line)]
        cut = re.search(r'[、，,；;]\s*[^§\s、，,；;]{1,12}?(?:法|條例|規則|規範)', seg)
        if cut: seg = seg[:cut.start()]
        out += [[SHORT[m.group(0)], n] for n in re.findall(r'§\s*(\d+(?:-\d+)?)', seg)]
    return out

def artno(s):
    m = re.search(r'第\s*([\d\-]+)\s*條', s); return m.group(1) if m else None
def tree_of(law):
    root = {'t': law['LawName'], 'c': [], 'a': []}; stack = [(-1, root)]; arts = {}
    for a in law['LawArticles']:
        if a['ArticleType'] == 'C':
            txt = a['ArticleContent'].strip(); raw = a['ArticleContent']
            lvl = next((i for i, k in enumerate(['編', '章', '節', '款', '目']) if re.match(r'^第\s*[一二三四五六七八九十百零]+\s*' + k, txt) or re.match(r'^第\s*[一二三四五六七八九十百零]+\s*[章節]之[一二三四五六七八九十]+', txt) and k in txt[:8]), None)
            if lvl is None: lvl = (len(raw) - len(raw.lstrip())) // 3
            node = {'t': re.sub(r'\s+', ' ', txt), 'c': [], 'a': []}
            while stack and stack[-1][0] >= lvl: stack.pop()
            stack[-1][1]['c'].append(node); stack.append((lvl, node))
        else:
            no = artno(a['ArticleNo'])
            if not no: continue
            arts[no] = a['ArticleContent']; stack[-1][1]['a'].append(no)
    return root, arts

# ── 題目 ──
ART = {ln: {artno(a['ArticleNo']): a['ArticleContent'] for a in L['LawArticles'] if a['ArticleType'] == 'A' and artno(a['ArticleNo'])} for ln, L in LAWDB.items()}
qs = {}
for q in Q:
    k = qkey(q); sid = subj_of(q); hq = H['q'][k]; note = hq['note'] or {}
    law = [[ALIAS.get(l, l), no] for l, no in QA.get(k, [])]
    if not law: law = supl(note.get('body'))
    law = [[l, no, ART[l][no]] for l, no in law if no in ART.get(l, {})]
    qs[k] = {'k': k, 's': sid, 'y': q['year'], 'sec': q['section'], 'no': q['num'], 'st': hq['st'],
             'o': hq['o'], 'a': hq['a'],
             'law': law, 'ref': QR.get(k, []), 'c': note.get('concept', ''), 'b': note.get('body', ''), 'dg': D.get(k)}
    if hq['aa']: qs[k]['aa'] = hq['aa']
    if hq['hw']: qs[k]['hw'] = hq['hw']

# 逐選項說明（從詳解拆，只搬原文）
sys.path.insert(0, os.path.dirname(__file__))
from optnotes import per_opt
for v in qs.values():
    o = per_opt(v['b'])
    if any(o): v['ox'] = o

# 邊界核對
for sid, name, sec, lo, hi, _ in SUBJ:
    for y in (110, 114):
        for n in (lo, hi):
            v = qs[f'{y}-{sec}-{n}']; print(f'  [{name}] {y}-{sec}-{n}: {v["c"][:24]}')

# ── 沒有單一法典的科目：依考點關鍵字分主題（只看我們自己寫的考點名稱）──
TOPICS = {
    'eth': [('律師倫理', '律師'), ('法官倫理', '法官|審判'), ('檢察官倫理', '檢察'), ('公證與司法行政', '公證|法院組織')],
    'pil': [('條約法', '條約|保留|維也納'), ('國家與承認', '承認|國家繼承|國家豁免|豁免|國籍'), ('海洋法與領土', '海洋|領海|大陸礁層|經濟海域|領土|劃界|島'),
            ('國際組織與聯合國', '聯合國|安理會|國際組織|大會'), ('國際爭端與國際法院', '國際法院|仲裁|爭端|管轄|特別分庭'),
            ('國際刑法與人權', '國際刑事|羅馬規約|人權|戰爭|戰俘|難民|引渡'), ('武力使用與國家責任', '武力|自衛|國家責任|反措施'), ('國際法基本原則與法源', '法源|習慣國際法|一般法律原則|禁反言|強行法|國際法')],
    'eng': [('契約', '契約|要約|承諾|contract|offer'), ('侵權', '侵權|誹謗|過失|tort|negligence|defamation'), ('訴訟程序', '訴|既判力|管轄|證據|res judicata|jurisdiction'),
            ('公司與商事', '公司|董事|股東|證券|票據|保險'), ('刑事', '刑|罪|犯'), ('憲法與公法', '憲法|行政|人權')],
}

# ── 法條架構（只計本科題目）──
subjects = []; LAWHW = {}
for sid, name, sec, lo, hi, laws in SUBJ:
    mine = [v for v in qs.values() if v['s'] == sid]
    hits = {}
    for v in mine:
        for l, no, _ in v['law']: hits.setdefault(l, {}).setdefault(no, []).append(v['k'])
    entry = {'id': sid, 'name': name, 'sec': sec, 'n': len(mine), 'free': sid == FREE_SUBJ,
             'nfree': len(mine) if sid == FREE_SUBJ else sum(v['y'] == FREE_YEAR for v in mine),
             'keys': sorted((v['k'] for v in mine), key=lambda k: (-int(k[:3]), int(k.split('-')[2]))), 'laws': []}
    for ln in laws:
        L = LAWDB[ln]; tree, arts = tree_of(L); h = hits.get(ln, {})
        lid = hashlib.sha1((sid + ln).encode()).hexdigest()[:8]
        def cnt(nd):
            ks = set(k for a in nd['a'] for k in h.get(a, []))
            for x in nd['c']: ks |= cnt(x)
            nd['n'] = len(ks); nd['k'] = len(nd['a']) + sum(x['k'] for x in nd['c']); return ks
        total = len(cnt(tree))
        hwa = {no: H['art'][(ln, no)] for no in arts if (ln, no) in H['art']}
        lj = {'id': lid, 'name': ln, 'url': L['LawURL'], 'mod': L['LawModifiedDate'], 'tree': tree, 'arts': arts, 'hits': h, 'hwa': sorted(hwa)}
        if sid == FREE_SUBJ: lj['hw'] = hwa            # 免費科目的條文筆記公開；其他科加密在 la_<id>.enc
        elif hwa: LAWHW[lid] = hwa
        json.dump(lj, open(os.path.join(OUT, f'law_{lid}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        entry['laws'].append({'id': lid, 'name': ln, 'n': total, 'k': tree['k'], 'mod': L['LawModifiedDate']})
    if sid in TOPICS:
        tp = {}
        for v in mine:
            t = next((name for name, rx in TOPICS[sid] if re.search(rx, v['c'] + ' ' + v['b'].split('\n')[0])), '其他')
            tp.setdefault(t, []).append(v['k'])
        entry['topics'] = [[name, tp[name]] for name, _ in TOPICS[sid] + [('其他', '')] if name in tp]
    subjects.append(entry)
    print(name, len(mine), '有法條', sum(bool(v['law']) for v in mine), [(l['name'], l['n']) for l in entry['laws']])

# ── 加密 ──
if not os.path.exists(KEYF): sys.exit('缺鑰匙 ' + KEYF)
KEY = base64.b64decode(open(KEYF).read().strip()); assert len(KEY) == 32
KID = hmac.new(KEY, b'yishi-kid', 'sha256').hexdigest()[:12]
aes = AESGCM(KEY)
def enc(name, data: bytes):
    iv = os.urandom(12)
    open(os.path.join(OUT, name), 'wb').write(iv + aes.encrypt(iv, gzip.compress(data, 9, mtime=0), name.encode()))
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode()

for f in os.listdir(OUT):
    if f.endswith('.enc'): os.remove(os.path.join(OUT, f))
free = {k: v for k, v in qs.items() if v['s'] == FREE_SUBJ or v['y'] == FREE_YEAR}
json.dump(free, open(os.path.join(OUT, 'free.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for s in subjects:
    if s['free']: continue
    enc(f"s_{s['id']}.enc", dump({k: v for k, v in qs.items() if v['s'] == s['id']}))
enc('elem.enc', open(ELEM, 'rb').read())
for lid, hwa in LAWHW.items(): enc(f'la_{lid}.enc', dump(hwa))
enc('check.enc', b'yishi-ok')

ver = hashlib.sha1(b''.join(open(os.path.join(OUT, f), 'rb').read() for f in sorted(os.listdir(OUT)) if f != 'meta.json')).hexdigest()[:10]
meta = {'ver': ver, 'kid': KID, 'upd': CH['UpdateDate'].split(' ')[0], 'nq': len(qs), 'years': [YEARS[0], YEARS[-1]], 'yearList': YEARS, 'freeYear': FREE_YEAR,
        'exam': {'name': '116 年司法官／律師考試第一試', 'date': '2027-08-07', 'reg': '116/4/19–4/28（預定）',
                 'src': 'https://wwwc.moex.gov.tw/main/exam/wFrmExamDetail.aspx?c=116110', 'srcNote': '考選部考試資訊（115/10/15 更新）'},
        'subjects': subjects}
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('題目', len(qs), '免費', len(free), 'ver', ver)
