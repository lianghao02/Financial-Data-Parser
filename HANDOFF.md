# HANDOFF

## 核心元資料 (Metadata)
- **Repository**：lianghao02/Financial-Data-Parser
- **Branch**：main
- **Commit SHA**：`e85b661`（繼 `v1.8.2` `e25be5f` 後之漏檔警示、單欄三步驟介面與 372 家金融機構碼數規則整合提交）
- **Skill Version**：v1.0.0
- **Task Type**：IMPROVE / HANDOFF
- **Local Path Hint**：08_Financial-Data-Parser

## 目前狀態
可交付（`e85b661` 已完成並推送至 `origin/main`；最新 26/26 自動化測試與 Worker 同步檢核全數通過，正式 Release 版本標記仍為 `v1.8.2`，待需要發布新版離線包時再統一升版打包）。

## 本輪目標
對齊最新提交實況（`6575e79`、`dba38b2`、`e85b661`）並更新治理文件與交接基線。

## 基準與已確認事實 (Baseline & Confirmed Facts)
- `v1.8.2`（`e25be5f`）已解決多工作表只讀首頁、跨行同帳號混戶與同名同大小靜默漏收問題並發布 Release。
- 2026-12-14 連續三筆功能提交已推至 `origin/main`：
  - `6575e79`：補齊漏檔警示面板與轉檔逐檔進度及完整錯誤回報。
  - `dba38b2`：簡化為單欄白話三步驟介面並優化 2D 降噪視覺與轉檔回饋。
  - `e85b661`：整合全台 372 家金融機構碼數規則（`js/bank-rules.js`、`scripts/import-bank-rules.cjs`）、帳號檢核補零與原則例外查詢彈窗。

## 已完成 (Completed)
- 核心解析與匯出：多工作表逐頁讀取、銀行＋帳號分群歸戶、同名檔保留提示、漏檔警示面板、單欄白話三步驟 UI、全台 372 家銀行帳號碼數規則與檢核補零。
- 跨專案第二波治理修補：更新 `AGENTS.md`（補齊開發期建置產物 `build:worker`／`build-css.ps1`、`js/bank-rules.js` 與 `npm test` 驗證邊界）並同步本交接檔。

## 異動檔案 (Changed Files)
- 本輪治理同步：`AGENTS.md`、`HANDOFF.md`（最近功能提交 `e85b661` 異動：`css/style.css`、`css/tailwind.css`、`index.html`、`js/app.js`、`js/bank-rules.js`、`scripts/import-bank-rules.cjs`、`tests/harness.js`、`tests/parser.test.js`）。

## 刻意未修改 (Do Not Do / Deliberately Omitted)
- 本輪未更動業務解析邏輯、未重包 `v1.8.2` 後之新 Release ZIP，亦未更動使用者原始資料。

## 尚未完成 (Remaining Work)
- **🔴 阻斷（必須修）**：無。
- **🟡 重要（當次修正）**：無。
- **🟢 改善建議（暫緩）**：既有 `file://` 離線包人工驗收與 2026-12-14 新功能（372 家碼數檢核與單欄三步驟介面）之實機多瀏覽器檢視可於下次正式升版發布（如 `v1.9.0`）時一併補齊。

## 驗證結果 (Validation)
### 已執行測試與結果
- `npm test`（含 `node scripts/build-worker-source.cjs --check` 與 `node --test tests/parser.test.js`）：PASS（`26/26` 通過）。
- `node --check js/bank-rules.js; node --check js/app.js`：PASS。
- `powershell -ExecutionPolicy Bypass -File scripts\qa.ps1`：PASS（含 `git diff --check`、敏感值掃描、Worker 同步檢查與 26 項回歸測試）。
### 尚未驗證項目
- `file://` 離線包人工驗收、完整瀏覽器三模式與大量檔案情境仍未全面人工驗收。
### 已知風險 (Known Risks)
- `main` 已包含 `v1.8.2` 之後的三筆功能改進（線上 GitHub Pages 與 `main` 同步），但 GitHub Release 離線包仍停在 `v1.8.2`；若使用者需以離線 ZIP 取得 372 家碼數檢核與新版介面，需另執行 Release 升版與 `scripts/package-release.ps1`。

## Git 狀態
- Commit：功能基線 `e85b661`（本輪治理文件修訂已提交並推送至 `origin/main`）
- Push：是
- Working Tree：Clean
- Branch：main

## 下一步建議動作 (Next Recommended Action)
日常進入維護模式；若要讓離線 ZIP 同步取得 372 家銀行碼數檢核與新介面，再另開 RELEASE 任務升版打包。

## 發布狀態 (Release Status)
線上版已包含 `e85b661`；離線包 Release 目前為 `v1.8.2`（需新版離線包時再走 RELEASE 流程）。
