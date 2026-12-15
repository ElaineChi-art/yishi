"""從每題詳解（note.body）拆出「每個選項」的說明 → qs.json 的 ox 欄。只搬詳解原文，不新增內容。"""
import json,re,os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def per_opt(body):
    out=['','','','']
    if not body: return out
    for line in body.split('\n'):
        line=line.strip()
        m=re.match(r'^✅\s*答案\s*([A-D])\s*(?:（[^）]*）)?\s*[:：]?\s*(.*)$',line)
        if m: out['ABCD'.index(m.group(1))]=m.group(2).strip(); continue
        if line.startswith('❌'):
            t=re.sub(r'^❌\s*','',line).rstrip('。. ')
            parts=re.split(r'(?:(?<=^)|(?<=[、，,；;。\s]))([A-D])(?=[一-鿿「『（(§\d])',t)
            segs=[(parts[k],parts[k+1].strip(' 、，,；;。')) for k in range(1,len(parts)-1,2)]
            if not segs: continue
            L,last=segs[-1]; tail=re.search(r'[，,]\s*((?:皆|均|都)[^，,]{0,14})$',last) or re.search(r'((?:皆|均|都)(?:對|錯|正確|錯誤|有誤|無誤)[^，,]{0,6})$',last)
            suf=''
            if tail: suf=tail.group(1); segs[-1]=(L,last[:tail.start()].rstrip(' ，,、'))
            for L,txt in segs:
                i='ABCD'.index(L)
                if txt and not out[i]: out[i]=txt+(f'（{suf}）' if suf else '')
    return out
