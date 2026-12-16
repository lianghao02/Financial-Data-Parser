# 08_Financial-Data-Parser Agent 開發規範

本專案遵循目前有效之全域開發憲法；本檔僅定義專案專屬規則與例外。

---

## 1. 技術棧與前端架構邊界
- **主力架構**：純靜態 Web（HTML5 / Vanilla JavaScript / CSS + 本機預編譯 Tailwind CSS），支援線上 GitHub Pages 與解壓離線包雙擊 `index.html`（`file://`）使用。
- **架構純粹性與開發期建置邊界**：
  - 執行期維持零外部執行依賴、免後端伺服器，**嚴禁引入 React、Vue 等前端框架**；如需打包獨立桌面應用程式，僅允許採用 Tauri（Rust + WebView2），嚴禁使用 Electron。
  - **開發期同步產物（不可遺漏）**：
    - `js/libs/xlsx.worker-source.js` 由 `npm run build:worker`（`scripts/build-worker-source.cjs`）自 `js/libs/xlsx.bundle.js` 產出，供 `file://` 下 Blob Worker 離線載入；更動 `xlsx.bundle.js` 後必須重新產生。
    - `css/tailwind.css` 由 `scripts/build-css.ps1` 編譯；新增 Tailwind 樣式類別時須重新編譯。
    - `js/bank-rules.js` 集中維護全台 372 家金融機構帳號碼數規則（由 `scripts/import-bank-rules.cjs` 匯入更新），`index.html` 須維持於 `js/app.js` 之前載入。
- **100% 離線機敏資安保證**：
  - 本工具專用於銀行交易明細、司法偵查與金融帳目解析。所有資料解析、轉檔與 Excel 匯出必須 **100% 於本機瀏覽器記憶體中執行**。
  - 核心相依套件（SheetJS、JSZip）全數由本機內附，**嚴禁發起外部網路請求或載入未授權外部 CDN**。

---

## 2. 業務領域與金融鑑識資料信任核心邊界
- **金融欄位精確度與防失真防線**：
  - **長數字、前導零與 372 家銀行碼數檢核**：身分證字號、銀行帳號、信用卡號、分行代碼開頭的 `0` 必須以純文字格式（String cell）輸出，**嚴禁被 Excel 自動轉為浮點數或科學記號**；帳號碼數檢核、補零與原則例外查詢須以 `js/bank-rules.js` 為準。
  - **編碼自適應相容**：必須支援公務與銀行常見之 `Big5`、`UTF-8`、`UTF-16 LE/BE` 自動辨識，杜絕中文亂碼。
  - **貨幣符號清洗與金額精確度**：貨幣符號（`$`, `,`, `+`）清理時嚴格保護小數點與負號，不可造成金額數值偏差。
  - **多工作表、同名檔與跨行歸戶保護**：
    - 來源活頁簿必須逐頁讀取（個別轉檔保留多工作表名稱；智慧歸戶與資料整合納入全頁）。
    - 智慧歸戶以「銀行＋帳號」分群：銀行不明時不跨行套用姓名，同銀行同帳號戶名衝突時不以最後一筆覆蓋。
    - 匯入同名或同大小檔案時加序號保留並提示，絕不靜默漏收。
- **資料信任與筆數一致性檢核 (Audit & Data Integrity)**：
  - 轉檔完成後，UI 介面必須透明回報審核數據：
    - 輸入檔案總數、解壓後 CSV／工作表檔數、逐檔進度與漏檔警示面板。
    - **來源讀取筆數 vs 匯出寫入總筆數**（必須明確顯示是否 100% 一致）。
    - 若有欄位缺失、格式異常或跳過項目，必須具體提示檔名與列號。

---

## 3. UI/UX 狀態語意
- **單欄白話三步驟介面與 2D 降噪視覺**：
  - 維持單欄三步驟白話引導與清楚的處理進度回饋（當前檔案、處理中分頁、漏檔與完整錯誤回報、完成下載反饋）。
  - 匯出模式清晰劃分：個別轉檔（保留原檔名與多工作表）、智慧歸戶（總覽＋明細分頁）、資料整合（合併單一大表）。

---

## 4. 核心驗證方式
- 修改 JavaScript 邏輯、銀行規則或 Worker 腳本後，必須執行語法檢查、Worker 同步檢查、自動化測試與 QA：
  ```powershell
  node --check js/bank-rules.js; node --check js/app.js
  npm test
  powershell -ExecutionPolicy Bypass -File scripts\qa.ps1
  ```
  - 若有異動 `js/libs/xlsx.bundle.js`，先執行 `npm run build:worker`。
