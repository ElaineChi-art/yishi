# 資料稽核：每一個上線檔案的來源與可販售理由（2026-12-15）

| 上線檔案 | 內容 | 來源 | 為什麼可以賣 |
|---|---|---|---|
| docs/data/law_*.json（30 個，公開） | 法條原文、編章節架構、每條被哪幾題引用（題號） | 法務部全國法規資料庫 ChLaw.json（UpdateDate 2026/12/4）；引用對應見下 | 法律、命令依著作權法第 9 條第 1 項第 1 款不得為著作權標的；引用對應是我們自己整理 |
| docs/data/free.json（公開） | 憲法 120 題＋其他科 109 年 280 題：題目、選項、公告答案、詳解、逐選項說明、關係圖、引用法條原文 | 題目＝labs-automation/judicial/data.js（考選部 109–114 年司律一試試題）；詳解＝notes.js；關係圖＝diagrams.js；條號＝laws.js QARTS/QREF（＋從我們詳解第一行補國際私法條號）；條文＝全國法規資料庫 | 考試試題依著作權法第 9 條第 1 項第 5 款不得為著作權標的；notes.js、diagrams.js、QARTS 為我們自己撰寫 |
| docs/data/s_*.enc（14 個，加密） | 其他 14 科全部題目，欄位同上 | 同上 | 同上 |
| docs/data/elem.enc（加密） | 要件筆記規則（事實字→要件＋條號，113 條） | kaoshi/docs/elem.js，我們自己撰寫的教科書通說「檢查方向」 | 自己的著作；只用法規資料庫驗證條號 |
| docs/data/check.enc | 固定字串，用來確認鑰匙正確 | — | — |
| docs/data/meta.json | 科目、題號清單、主題分類、考試日期 | build.py 產生；考試日期出自考選部 https://wwwc.moex.gov.tw/main/exam/wFrmExamDetail.aspx?c=116110 | 事實資訊 |
| docs/*.html/js/png | 程式與圖示 | 自己寫／自己畫 | — |

## 確認**沒有**放進來的（她個人用、有版權）
- mm.json／mm.enc（書的心智圖照片轉文字）— build.py 完全不讀
- kaoshi docs/data/sh.json、sh.enc、sh_emb.json、build/sh.py、sh_emb.py（老師書的審題庫）— 不讀
- kaoshi 的 sem.js、rerank.js、shenti.js、emb_*.bin（審題庫／語意比對相關）— 不搬
- contract-*.js、minsu-*、nida-*、shenlun-*、sr-*.js、key-data.js、moban-data.js 等任何講義、書、課程資料 — 不讀
- 檢查方式：`grep -l` 上述檔名於 build/build.py 為零；上線檔案清單即上表。

## 注意
- 部分歷屆題依出題當時法令；App 內免責聲明已說明以現行法為準。
- 詳解為自撰，錯誤責任在我們，App 內提供更正管道（Gumroad 聯絡賣家）。
