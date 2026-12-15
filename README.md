# 一試通（yishi）— 司律一試考古題 App

線上：https://elainechi-art.github.io/yishi/

- 免費：憲法 180 題全部＋其他 14 科每天 10 題（109 年試閱題）
- 完整版 NT$790（116 年考季）：15 科 2,700 題（107–115 年）、知識地圖逐章練、要件筆記
- 全部功能：白話詳解、逐選項說明、關係圖、法條原文、間隔重複、錯題本、統計、考試倒數、離線 PWA

## 架構
- `build/build.py`：產生 `docs/data/`（來源與合法性見 DATA_AUDIT.md）。付費科目以 AES-256-GCM 加密（先 gzip，AAD＝檔名），鑰匙 `~/Library/Yishi/content-key.b64`（chmod 600，不進 git）。
- `docs/`：GitHub Pages 靜態 PWA（index.html＋app.js＋sw.js），`config.js` 放購買網址等公開設定。
- `gas/Code.js`：序號驗證服務（Google Apps Script，只收 POST）。App 送序號＋隨機裝置代號 → GAS 向 Gumroad `/v2/licenses/verify` 驗證（退款／爭議即失效）→ 通過才回傳解密鑰匙；每組序號限 3 台裝置。機密都在 Script Properties。
- App 拿到鑰匙後先解 `check.enc` 確認，再存成**不可匯出**的 CryptoKey（IndexedDB）；每 14 天上線複查一次。改 localStorage 沒有用，沒有鑰匙解不開題庫。

## 學霸手寫筆記
- 來源檔在 `~/Projects/yishi-content/hw/`（不進 repo，因為是付費內容）：`out/q_*.json` 題目筆記、`out/a_*.json` 條文筆記、`errata.json` 題庫勘誤、`out/notes_fix.json` 勘誤題的新詳解；規格見該資料夾 GUIDE.md。
- 驗證：`python3 ~/Projects/yishi-content/hw/tools/validate.py`（畫線字串、條號、✓✗ 與公告答案一致、無空白）。
- build.py 透過 `tools/export.py` 讀進來：題目筆記放在每題的 `hw` 欄（跟題目一起加密），條文筆記免費科目放在 law 檔、其他科加密成 `la_<id>.enc`。
- 測試：`~/Projects/cv-book/.venv/bin/python tools/e2e_hw.py`（截圖到 scratchpad/notes）。

## 指令
```
python3 build/build.py                       # 重建資料（題目或詳解更新後）
node tools/gas_local.mjs 18977               # 本機跑真的 gas/Code.js（測試用）
(cd docs && python3 -m http.server 18976)
~/Projects/cv-book/.venv/bin/python tools/e2e.py   # 端到端測試＋截圖
python3 tools/gas_setup.py [GUMROAD_PRODUCT_ID]    # 授權 GAS 後：寫入屬性＋冒煙測試
cd gas && clasp push -f && clasp create-deployment -i <部署ID>   # 更新 GAS
```
換鑰匙：刪 content-key.b64 重新產生 → build.py → gas_setup.py（App 偵測 kid 不同會自動用存著的序號重新驗證）。
