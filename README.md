# 📊 金融資料 CSV 轉 Excel 解析工具 (Financial Data Parser)

[![Version](https://img.shields.io/badge/version-v1.8.2-blue.svg?style=flat-square)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg?style=flat-square)](LICENSE)
[![GitHub Pages](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-brightgreen.svg?style=flat-square&logo=github)](https://lianghao02.github.io/Financial-Data-Parser/)
[![Offline Ready](https://img.shields.io/badge/Offline-Ready-orange.svg?style=flat-square)](https://github.com/lianghao02/Financial-Data-Parser/releases)

一套專為**司法偵查、金融鑑識與公務作業**設計的免安裝 CSV / ZIP 轉 Excel 工具。
支援多種編碼自動辨識、帳號身分證字號前導零保護、ZIP 批次解壓及智慧歸戶分頁匯出。

> 🛡️ **資安保證**：核心轉檔與資料解析 **100% 於本機瀏覽器記憶體中執行**，零伺服器後端、零資料上傳外洩風險，無網路環境亦可安心使用。

---

## 專案概念與開發原因

銀行交易解析工具在瀏覽器內將 CSV 或 ZIP 中的交易資料整理為 Excel。開發動機是直接用 Excel 開啟銀行 CSV 容易出現亂碼、帳號前導零消失或長數字轉成科學記號，且多帳戶資料需要反覆人工整理。

採純前端及本機函式庫，將識別欄位預設視為文字，並提供分檔、合併與彙整輸出。重點是保留資料意義與可核對性，而非單純把檔案轉成另一種格式。

**典型流程**：加入 CSV／ZIP → 確認編碼與欄位 → 選擇輸出模式 → 匯出 Excel → 核對筆數、帳號與金額。

## 🚀 快速開始（選擇您的使用方式）

本工具提供「線上直接使用」與「免安裝離線可攜包」兩種方式：

### 🌐 方式一：線上即開即用（推薦・最快速）
不需下載任何檔案，直接透過瀏覽器開啟即可開始使用：
👉 **[點此直接開啟線上版工具](https://lianghao02.github.io/Financial-Data-Parser/)**

---

### 📦 方式二：下載免安裝離線包（公務／隔離內網專用）
若您的電腦位於無網際網路連線之公務內網或機密環境，請下載離線包：

1. 前往 **[Releases 發布頁面](https://github.com/lianghao02/Financial-Data-Parser/releases)**。
2. 下載最新的 **`Financial-Data-Parser-v1.8.2.zip`**。
3. 下載後解壓縮該 ZIP 壓縮檔至任意資料夾。
4. 雙擊開啟資料夾內的 **`index.html`**（支援 Chrome、Edge、Firefox 等任一現代瀏覽器），即可完全離線使用！

---

## ✨ 核心特色與功能

- 🛡️ **前導零完整保留**：輸出時自動鎖定文字格式，防止 Excel 自動吃掉銀行帳號、身分證字號或分行代碼開頭的 `0`。
- 🔍 **多編碼自動辨識**：精準相容判斷 `UTF-8`、`Big5`、`UTF-16 LE/BE` 編碼，解決公務系統匯出常見的亂碼困擾。
- 🗜️ **ZIP 批次解壓縮**：直接拖曳多個 ZIP 壓縮檔，內建防護機制（最多 3 層、500 個檔案、解壓總容量上限 500 MB）自動遞迴解壓並批次轉換工作表。
- 📑 **三大匯出模式**（全面支援讀取來源 Excel 全部分頁）：
  1. **個別轉檔**：保留原始檔名與多工作表分頁名稱，一對一產出獨立的 `.xlsx`。
  2. **智慧歸戶**：依「銀行＋帳號」辨識歸戶（銀行不明不跨行套用，同銀行同帳號戶名衝突不以最後一筆覆蓋），彙整產生單一 Excel（首頁開戶人總覽 + 明細分頁）。
  3. **資料整合**：將所有工作表資料相接合併至單一工作表（自動略過重複標題列並維持金額欄位清洗），便於後續樞紐分析。
- 📄 **同名檔案保留**：匯入同名或同大小檔案時自動加序號保留並提示，不靜默略過。
- 🧹 **貨幣符號智慧清洗**：自動過濾 `$`, `,`, `+` 與 `.00` 尾碼，保留乾淨純數字。
- 📦 **零相依與無外部 CDN 依賴**：核心函式庫（SheetJS、JSZip）全數本機內附，完全離線亦可正常運作。

---

## 📖 操作步驟教學

```mermaid
flowchart TD
    A["拖曳或選取 .csv / .xlsx / .xls / .zip\n(100% 本機瀏覽器記憶體，零伺服器上傳)"] --> B{"是否為 ZIP?"}
    B -->|"是"| C["JSZip 遞迴解壓防護\n(最多 3 層、500 檔、解壓上限 500 MB)"]
    B -->|"否"| D["傳入 Blob 內建 Web Worker"]
    C --> D

    D --> E["自動辨識 UTF-8 / Big5 / UTF-16\n讀取全部分頁＋清洗貨幣符號＋鎖定文字格式保前導 0"]
    E --> F{"選擇匯出模式"}

    F -->|"1. 個別轉檔"| G["保留來源多工作表名稱\n一對一產出獨立 .xlsx"]
    F -->|"2. 智慧歸戶"| H["預掃描建立 銀行:帳號 → 戶名 索引\n(銀行不明不跨行套用；同銀行帳號不同戶名保留衝突不覆寫)"]
    H --> H2["產出單一 .xlsx：\n首頁「開戶人」總覽 ＋ 各帳戶明細分頁 (上限 31 字元防重名)"]
    F -->|"3. 資料整合"| I["比對首列標題：重複標題僅略過列並保留欄位定義做清洗\n彙整為單一「合併彙總」工作表"]

    G & H2 & I --> J["本機產生 .xlsx 觸發瀏覽器下載"]
```

1. **上傳檔案**：將一或多個 `.csv`、`.zip` 檔案拖曳至畫面虛線框內，或點擊框框選取檔案。
2. **選擇匯出模式**：
   - 若要維持獨立檔案請選「個別轉檔」。
   - 若要整理同一對象多個帳戶請選「智慧歸戶」。
   - 若要彙整大表請選「資料整合」。
3. **功能設定（右側面板）**：
   - **資料格式**：預設「純文字（保留首位 0）」，亦可切換為數值或自動辨識。
   - **清除貨幣符號**：勾選後將自動清除金額欄位的符號。
   - **分頁名稱前綴／匯出檔名**：可依業務需求自訂產出檔名。
4. **立即轉檔**：點擊「立即轉檔」按鈕，轉換完成後系統將自動下載 Excel 檔案。

---

## 💻 開發與自訂建置

本專案為純 HTML5 / Vanilla JavaScript 靜態架構，無須安裝 Node.js 或建置工具即可修改與執行。

### 本機檢視與開發
```powershell
# 複製專案
git clone https://github.com/lianghao02/Financial-Data-Parser.git
cd Financial-Data-Parser

# 直接使用瀏覽器開啟 index.html
start index.html
```

### 語法與品質檢核
```powershell
# 檢查 JavaScript 語法
node --check js/app.js

# 執行轉換回歸測試（Node.js 20 以上；全部使用虛構的合成資料，執行與發布本身不需要 Node.js）
npm test

# 執行品質檢核與敏感資訊掃描
powershell -ExecutionPolicy Bypass -File scripts/qa.ps1
```

### 打包離線發布 ZIP
```powershell
# 執行打包腳本（產出於 dist/ 目錄）
powershell -ExecutionPolicy Bypass -File scripts/package-release.ps1 -Version "v1.8.2"
```

---

## 📋 版本歷程

詳細變更紀錄請參閱 [CHANGELOG.md](CHANGELOG.md)。

---

## 📄 授權條款

本專案採用 [MIT License](LICENSE) 授權。
內附之第三方函式庫（SheetJS、JSZip）遵循其各自之開源授權協議。

## 已知 Bug、限制與疑難排解

以下區分已確認問題、功能限制及待驗證項目；歷史修正不代表舊發行包已自動更新，也不代表本次文件更新重新完成所有功能測試。

| 狀態 | 情境 | 處理方式 |
|---|---|---|
| 原始資料限制 | 來源檔已遺失前導零或數字精度。 | 工具無法還原未保存的資訊；優先使用銀行原始匯出檔。 |
| 編碼限制 | 自動辨識無法保證所有 UTF-8／Big5／UTF-16 變體皆正確。 | 匯出前抽查中文、欄位與分隔；亂碼時先確認來源編碼。 |
| 資源／格式限制 | 大型 ZIP 占用記憶體；改成數值欄位可能破壞識別碼。 | 分批處理並維持帳號等欄位為文字；金額另核對負號、小數與總額。 |

v1.8.2 的更新內容見 [CHANGELOG.md](CHANGELOG.md)。轉換成功不代表資料內容已完成稽核；回報時提供假帳號與少量可重現 CSV，勿附真實銀行交易。

### 問題回報

請提供使用版本／啟動方式、作業系統與相關環境、重現步驟、預期及實際結果，以及去識別的錯誤訊息或最小樣本。先保留現場與來源資料；不要附真實案件、完整帳號、密碼、Token 或 API Key。版本修正以對應原始碼與發行包為準。


### 離線 Worker 資源維護

轉檔 Worker 將專案內附的 XLSX 套件直接放入 Blob，不使用 CDN 或 Worker 相對網址。`js/libs/xlsx.bundle.js` 保留為套件來源；更新套件後執行 `npm run build:worker`，產生可直接由傳統 script 載入的 `js/libs/xlsx.worker-source.js`。執行與離線 ZIP 不需要 Node.js。`npm test` 與 `scripts/qa.ps1` 會確認兩份資源同步，測試不再預先注入 XLSX。

v1.8.2（2026-11-17）與先前 v1.8.1（2026-10-22）均已完成禁止網路載入的自動化測試與線上版瀏覽器實測，詳見 [CHANGELOG.md](CHANGELOG.md)。因瀏覽器安全政策限制，雙擊離線 ZIP 以 `file://` 開啟的實機驗收仍待人工完成。
