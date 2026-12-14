const app = (function () {
    // 私有變數
    let dropZone, fileInput, fileListEl, convertBtn, loadingOverlay;
    let loadingTitleEl, loadingDetailEl, loadingProgressBar, loadingProgressText, cancelConvertBtn;
    let importWarningPanel, convertReportPanel;
    let settingCellType, settingStripCurrency, settingSheetPrefix, settingThemeColor, themeColorLabel, settingCustomFilename;
    let sheetPrefixGroup, filenamePreviewEl, cellTypeHintEl, settingsSummaryTextEl;
    let dropzonePrimaryText, dropzoneCompactText;
    let clearAllBtn, fileListTitle;
    let filesToProcess = [];
    let skippedImportEntries = [];
    let lastConvertTotal = 0;
    let isConverting = false;

    // 配置 (預設值由 HTML 結構決定，此處為狀態同步)
    const CONFIG = {
        cellType: 'text',
        stripCurrency: true,
        sheetPrefix: '',
        themeColor: '#1E3A8A',
        customFilename: ''
    };

    // ZIP 解壓防護：避免單次操作耗盡瀏覽器記憶體。
    const ZIP_LIMITS = {
        maxDepth: 3,
        maxEntries: 500,
        maxUncompressedBytes: 500 * 1024 * 1024
    };

    function zipLimitError(message) {
        const error = new Error(message);
        error.code = 'ZIP_LIMIT';
        return error;
    }

    // 檔名（含 ZIP 內檔名）可能含 < > & 等字元，寫入 innerHTML 前一律跳脫，避免被當成 HTML 解析。
    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    function showToast(message, type = 'info') {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `toast-enter flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg text-white max-w-sm pointer-events-auto`;
        
        if (type === 'error') {
            toast.classList.add('bg-red-700');
            toast.innerHTML = `<svg class="w-6 h-6 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
        } else if (type === 'success') {
            toast.classList.add('bg-green-700');
            toast.innerHTML = `<svg class="w-6 h-6 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" /></svg>`;
        } else {
            toast.classList.add('bg-blue-600');
            toast.innerHTML = `<svg class="w-6 h-6 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
        }

        toast.innerHTML += `<div class="text-sm font-medium break-words">${escapeHtml(message)}</div>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.remove('toast-enter');
            toast.classList.add('toast-leave');
            toast.addEventListener('animationend', () => toast.remove());
        }, 3000);
    }

    function init() {
        dropZone = document.getElementById("drop-zone");
        fileInput = document.getElementById("file-input");
        fileListEl = document.getElementById("file-list");
        convertBtn = document.getElementById("convert-btn");
        loadingOverlay = document.getElementById("loading-overlay");
        loadingTitleEl = document.getElementById("loading-title");
        loadingDetailEl = document.getElementById("loading-detail");
        loadingProgressBar = document.getElementById("loading-progress-bar");
        loadingProgressText = document.getElementById("loading-progress-text");
        cancelConvertBtn = document.getElementById("cancel-convert-btn");
        importWarningPanel = document.getElementById("import-warning-panel");
        convertReportPanel = document.getElementById("convert-report-panel");
        clearAllBtn = document.getElementById("clear-all-btn");
        fileListTitle = document.getElementById("file-list-title");
        dropzonePrimaryText = document.getElementById("dropzone-primary-text");
        dropzoneCompactText = document.getElementById("dropzone-compact-text");

        settingCellType = document.getElementById("setting-cell-type");
        settingStripCurrency = document.getElementById("setting-strip-currency");
        settingSheetPrefix = document.getElementById("setting-sheet-prefix");
        settingThemeColor = document.getElementById("setting-theme-color");
        themeColorLabel = document.getElementById("theme-color-label");
        settingCustomFilename = document.getElementById("setting-custom-filename");
        sheetPrefixGroup = document.getElementById("sheet-prefix-group");
        filenamePreviewEl = document.getElementById("filename-preview");
        cellTypeHintEl = document.getElementById("cell-type-hint");
        settingsSummaryTextEl = document.getElementById("settings-summary-text");

        setupEventListeners();
        setupSettingsListeners();
        syncModeUI();
        syncSettingsSummary();
        updateConvertBtn();
    }

    function getSelectedMode() {
        if (typeof document.querySelector === 'function') {
            const checked = document.querySelector('input[name="export-mode"]:checked');
            if (checked && checked.value) return checked.value;
        }
        return 'individual';
    }

    function getTodayRocString() {
        const now = new Date();
        const yy = (now.getFullYear() - 1911).toString().padStart(3, '0');
        const mm = (now.getMonth() + 1).toString().padStart(2, '0');
        const dd = now.getDate().toString().padStart(2, '0');
        return `${yy}${mm}${dd}`;
    }

    function setDragVisual(active) {
        if (!dropZone) return;
        dropZone.classList.toggle("is-dragover", active);
        if (dropzonePrimaryText) {
            dropzonePrimaryText.textContent = active
                ? "放開滑鼠，立即加入待轉檔清單"
                : "把檔案或資料夾拖到這裡，或點此選取";
        }
        if (dropzoneCompactText) {
            dropzoneCompactText.textContent = active
                ? "放開滑鼠，加入更多檔案"
                : "點擊或拖曳，繼續加入更多檔案";
        }
    }

    function syncModeUI() {
        const mode = getSelectedMode();
        if (sheetPrefixGroup) {
            sheetPrefixGroup.classList.toggle("hidden", mode !== "merged_sheets");
        }
        if (filenamePreviewEl) {
            const custom = CONFIG.customFilename;
            if (mode === "individual") {
                filenamePreviewEl.textContent = custom
                    ? `會依序存成：${custom}_1.xlsx、${custom}_2.xlsx …`
                    : "留空時會保留原本檔名並存成 .xlsx";
            } else {
                const autoName = `${getTodayRocString()}_Merged_Report.xlsx`;
                filenamePreviewEl.textContent = custom
                    ? `會合併存成：${custom}.xlsx`
                    : `留空時會自動命名為：${autoName}`;
            }
        }
        updateConvertBtn();
    }

    function syncSettingsSummary() {
        if (cellTypeHintEl) {
            if (CONFIG.cellType === 'text') {
                cellTypeHintEl.textContent = "適合銀行帳號、身分證字號，不會吃掉開頭的 0。";
            } else if (CONFIG.cellType === 'number') {
                cellTypeHintEl.textContent = "金額會轉成可加總的數字；銀行帳號仍維持文字不失真。";
            } else {
                cellTypeHintEl.textContent = "由系統依內容自行判斷文字或數字格式。";
            }
        }
        if (settingsSummaryTextEl) {
            const typeText = CONFIG.cellType === 'text'
                ? '不吃掉開頭的 0'
                : (CONFIG.cellType === 'number' ? '金額轉可計算數字' : '系統自動判斷格式');
            const currencyText = CONFIG.stripCurrency ? '自動清理金額符號' : '保留原金額符號';
            const extras = [];
            if (CONFIG.customFilename) extras.push('自訂檔名');
            if (CONFIG.sheetPrefix && getSelectedMode() === 'merged_sheets') extras.push('自訂分頁開頭');
            const isDefault = CONFIG.cellType === 'text' && CONFIG.stripCurrency && extras.length === 0;
            const prefix = isDefault ? '預設：' : '已調整：';
            settingsSummaryTextEl.textContent = `${prefix}${typeText}・${currencyText}${extras.length ? '・' + extras.join('・') : ''}`;
        }
    }

    function setupEventListeners() {
        dropZone.addEventListener("dragover", (e) => {
            e.preventDefault();
            setDragVisual(true);
        });

        dropZone.addEventListener("dragleave", (e) => {
            if (!e.relatedTarget || (dropZone.contains && !dropZone.contains(e.relatedTarget))) {
                setDragVisual(false);
            }
        });

        dropZone.addEventListener("drop", async (e) => {
            e.preventDefault();
            setDragVisual(false);

            if (e.dataTransfer.items) {
                try {
                    loadingOverlay.style.display = 'flex';
                    updateLoadingStatus("正在讀取檔案...", "正在掃描您拖進來的檔案與資料夾，請稍候。", null, false);
                    if (window.location.protocol === 'file:') {
                        await handleFiles(Array.from(e.dataTransfer.files));
                    } else {
                        const items = Array.from(e.dataTransfer.items);
                        const entries = items
                            .filter(item => item.kind === 'file')
                            .map(item => item.webkitGetAsEntry ? item.webkitGetAsEntry() : (item.getAsEntry ? item.getAsEntry() : null))
                            .filter(entry => entry !== null);

                        const scanSkipped = [];
                        const files = await getAllFileEntries(entries, scanSkipped);
                        if (files.length === 0 && e.dataTransfer.files.length > 0) {
                            await handleFiles(Array.from(e.dataTransfer.files), scanSkipped);
                        } else {
                            await handleFiles(files, scanSkipped);
                        }
                    }
                } catch (err) {
                    console.error("⚠️ 資料夾掃描發生意外:", err);
                    showToast("讀取資料夾時發生錯誤：" + err.message, "error");
                } finally {
                    loadingOverlay.style.display = 'none';
                }
            } else {
                handleFiles(Array.from(e.dataTransfer.files));
            }
        });

        dropZone.addEventListener("click", () => fileInput.click());
        dropZone.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInput.click();
            }
        });

        fileInput.addEventListener("change", (e) => {
            handleFiles(Array.from(e.target.files));
            fileInput.value = "";
        });

        convertBtn.addEventListener("click", handleConvert);

        if (cancelConvertBtn) {
            cancelConvertBtn.addEventListener("click", cancelConvert);
        }

        if (typeof document.querySelectorAll === 'function') {
            document.querySelectorAll('input[name="export-mode"]').forEach((radio) => {
                radio.addEventListener("change", () => {
                    syncModeUI();
                    syncSettingsSummary();
                });
            });
        }

        clearAllBtn.addEventListener("click", () => {
            filesToProcess = [];
            clearImportWarnings();
            clearConvertReport();
            updateFileList();
            updateConvertBtn();
        });
    }

    function updateLoadingStatus(title, detail, progressPercent, showCancel) {
        if (loadingTitleEl && title !== undefined) loadingTitleEl.textContent = title;
        if (loadingDetailEl && detail !== undefined) loadingDetailEl.textContent = detail;
        if (loadingProgressBar) {
            if (typeof progressPercent === 'number' && !isNaN(progressPercent)) {
                const clamped = Math.max(0, Math.min(100, Math.round(progressPercent)));
                loadingProgressBar.style.width = `${clamped}%`;
                if (loadingProgressText) loadingProgressText.textContent = `${clamped}%`;
            } else if (progressPercent === null) {
                loadingProgressBar.style.width = '30%';
                if (loadingProgressText) loadingProgressText.textContent = '處理中...';
            }
        }
        if (cancelConvertBtn && typeof showCancel === 'boolean') {
            cancelConvertBtn.classList.toggle("hidden", !showCancel);
        }
    }

    function clearImportWarnings() {
        skippedImportEntries = [];
        if (importWarningPanel) {
            importWarningPanel.innerHTML = "";
            importWarningPanel.classList.add("hidden");
        }
    }

    function renderImportWarnings() {
        if (!importWarningPanel) return;
        if (skippedImportEntries.length === 0) {
            importWarningPanel.innerHTML = "";
            importWarningPanel.classList.add("hidden");
            return;
        }
        const listHtml = skippedImportEntries.map((item) =>
            `<li><strong>${escapeHtml(item.name)}</strong>：${escapeHtml(item.reason)}</li>`
        ).join("");
        importWarningPanel.innerHTML = `
            <div class="alert-panel-header">
                <span>有 ${skippedImportEntries.length} 個檔案無法讀取（已略過，請檢查）</span>
                <button type="button" id="close-import-warning-btn" class="alert-panel-close">關閉</button>
            </div>
            <ul class="alert-panel-list">${listHtml}</ul>
        `;
        importWarningPanel.classList.remove("hidden");
        const closeBtn = document.getElementById("close-import-warning-btn");
        if (closeBtn) closeBtn.addEventListener("click", clearImportWarnings);
    }

    function clearConvertReport() {
        if (convertReportPanel) {
            convertReportPanel.innerHTML = "";
            convertReportPanel.classList.add("hidden");
            convertReportPanel.classList.remove("alert-panel-success");
            convertReportPanel.classList.add("alert-panel-error");
        }
    }

    function renderConvertSuccessReport(total, succeeded, rowCount, outputs) {
        if (!convertReportPanel) return;
        const rowsText = typeof rowCount === 'number' && rowCount > 0
            ? `（共整理約 ${rowCount.toLocaleString('zh-TW')} 筆資料）`
            : '';
        let filesSummary = '';
        if (Array.isArray(outputs) && outputs.length > 0) {
            const shown = outputs.slice(0, 3).map(escapeHtml).join('、');
            const more = outputs.length > 3 ? ` 等共 ${outputs.length} 個 Excel 檔` : '';
            filesSummary = `<div class="text-xs mt-1 font-semibold opacity-90">已下載：${shown}${more}</div>`;
        }
        convertReportPanel.classList.remove("alert-panel-error", "hidden");
        convertReportPanel.classList.add("alert-panel-success");
        convertReportPanel.innerHTML = `
            <div class="alert-panel-header">
                <span>轉檔完成！共處理 ${succeeded} 個檔案${rowsText}，已開始下載。</span>
                <button type="button" id="close-convert-report-btn" class="alert-panel-close">關閉</button>
            </div>
            ${filesSummary}
        `;
        const closeBtn = document.getElementById("close-convert-report-btn");
        if (closeBtn) closeBtn.addEventListener("click", clearConvertReport);
    }

    function renderConvertFailureReport(total, succeeded, errors) {
        if (!convertReportPanel) return;
        if (!errors || errors.length === 0) {
            clearConvertReport();
            return;
        }
        const failed = errors.length;
        const listHtml = errors.map((msg) => `<li>${escapeHtml(msg)}</li>`).join("");
        convertReportPanel.classList.remove("alert-panel-success", "hidden");
        convertReportPanel.classList.add("alert-panel-error");
        convertReportPanel.innerHTML = `
            <div class="alert-panel-header">
                <span>以下 ${failed} 個檔案轉檔失敗（成功 ${succeeded} / 共 ${total} 檔）</span>
                <button type="button" id="close-convert-report-btn" class="alert-panel-close">關閉</button>
            </div>
            <ul class="alert-panel-list">${listHtml}</ul>
        `;
        const closeBtn = document.getElementById("close-convert-report-btn");
        if (closeBtn) closeBtn.addEventListener("click", clearConvertReport);
    }

    function setupSettingsListeners() {
        settingCellType.addEventListener("change", (e) => {
            CONFIG.cellType = e.target.value;
            syncSettingsSummary();
        });
        settingStripCurrency.addEventListener("change", (e) => {
            CONFIG.stripCurrency = e.target.checked;
            syncSettingsSummary();
        });
        settingSheetPrefix.addEventListener("input", (e) => {
            CONFIG.sheetPrefix = e.target.value.trim();
            syncSettingsSummary();
        });
        settingThemeColor.addEventListener("input", (e) => {
            const color = e.target.value;
            themeColorLabel.textContent = color;
            document.documentElement.style.setProperty('--color-primary', color);
            document.documentElement.style.setProperty('--color-primary-hover', color);
            CONFIG.themeColor = color;
        });
        settingCustomFilename.addEventListener("input", (e) => {
            CONFIG.customFilename = e.target.value.trim();
            syncModeUI();
            syncSettingsSummary();
        });
    }

    async function scanFiles(entry, skippedList = []) {
        return new Promise((resolve) => {
            const entryName = (entry && (entry.fullPath || entry.name)) || '未知項目';
            if (entry.isFile) {
                entry.file((file) => resolve([file]), (err) => {
                    console.warn("⚠️ 讀取實體檔案失敗:", entryName, err);
                    skippedList.push({
                        name: entryName,
                        reason: "讀取實體檔案失敗：" + (err && err.message ? err.message : String(err || "未知錯誤"))
                    });
                    resolve([]);
                });
            } else if (entry.isDirectory) {
                const dirReader = entry.createReader();
                let allEntries = [];
                function readNext() {
                    dirReader.readEntries(async (entries) => {
                        if (entries.length > 0) {
                            for (let i = 0; i < entries.length; i++) {
                                const subFiles = await scanFiles(entries[i], skippedList);
                                allEntries.push(...subFiles);
                            }
                            readNext();
                        } else {
                            resolve(allEntries);
                        }
                    }, (err) => {
                        console.warn("⚠️ 讀取資料夾失敗:", entryName, err);
                        skippedList.push({
                            name: entryName,
                            reason: "讀取資料夾失敗：" + (err && err.message ? err.message : String(err || "未知錯誤"))
                        });
                        resolve(allEntries);
                    });
                }
                readNext();
            } else {
                resolve([]);
            }
        });
    }

    async function getAllFileEntries(entries, skippedList = []) {
        let allFiles = [];
        for (const entry of entries) {
            const files = await scanFiles(entry, skippedList);
            allFiles.push(...files);
        }
        return allFiles;
    }

    async function handleFiles(files, preSkipped = []) {
        const batchSkipped = Array.isArray(preSkipped) ? preSkipped.slice() : [];
        let hasZip = false;
        for (let file of files) {
            if (file.name.toLowerCase().endsWith('.zip')) {
                hasZip = true;
                break;
            }
        }

        if (hasZip) {
            loadingOverlay.style.display = 'flex';
            updateLoadingStatus("正在解開壓縮檔...", "正在讀取 ZIP 裡面的檔案，請稍候。", null, false);
            await new Promise(resolve => setTimeout(resolve, 50));
        }

        for (let file of files) {
            try {
                const ext = file.name.split('.').pop().toLowerCase();
                if (['csv', 'xlsx', 'xls'].includes(ext)) {
                    // 同名同大小不代表內容相同；保留每份來源並避免輸出檔名衝突。
                    const originalName = file.name;
                    let candidateName = originalName;
                    let counter = 1;
                    const extIdx = originalName.lastIndexOf('.');
                    while (filesToProcess.some(f => f.name === candidateName)) {
                        candidateName = `${originalName.substring(0, extIdx)}_(${counter++})${originalName.substring(extIdx)}`;
                    }
                    if (candidateName !== originalName) {
                        file = new File([file], candidateName, { type: file.type, lastModified: file.lastModified });
                        showToast(`同名檔案已保留為 ${candidateName}`, 'info');
                    }
                    filesToProcess.push(file);
                } else if (ext === 'zip') {
                    const zipState = { entries: 0, uncompressedBytes: 0, skipped: [], zipName: file.name };
                    await processZipFile(file, zipState);
                    if (zipState.skipped.length > 0) {
                        batchSkipped.push(...zipState.skipped);
                    }
                }
            } catch (err) {
                console.warn(`⚠️ 處理檔案 ${file.name} 時發生錯誤:`, err);
                const errMsg = err && err.message ? err.message : String(err || "未知錯誤");
                batchSkipped.push({ name: file.name, reason: `處理失敗：${errMsg}` });
                showToast(`處理檔案 ${file.name} 時發生錯誤：${errMsg}`, "error");
            }
        }

        if (batchSkipped.length > 0) {
            skippedImportEntries.push(...batchSkipped);
            renderImportWarnings();
            showToast(`有 ${batchSkipped.length} 個檔案無法讀取已略過，請看清單下方的明細。`, "error");
        }

        if (hasZip) loadingOverlay.style.display = 'none';
        updateFileList();
        updateConvertBtn();
    }

    async function processZipFile(fileOrBlob, state, depth = 0) {
        if (depth > ZIP_LIMITS.maxDepth) {
            throw zipLimitError(`ZIP 巢狀層數超過 ${ZIP_LIMITS.maxDepth} 層限制`);
        }

        try {
            const zip = new JSZip();
            const contents = await zip.loadAsync(fileOrBlob);
            for (const filename of Object.keys(contents.files)) {
                try {
                    const zipEntry = contents.files[filename];
                    if (zipEntry.dir) continue;

                    const normalizedPath = filename.replace(/\\/g, '/');
                    if (normalizedPath.includes('__MACOSX/') || normalizedPath.split('/').pop().startsWith('.')) continue;

                    state.entries++;
                    if (state.entries > ZIP_LIMITS.maxEntries) {
                        throw zipLimitError(`ZIP 檔案數超過 ${ZIP_LIMITS.maxEntries} 個限制`);
                    }

                    const expectedSize = Number(zipEntry._data && zipEntry._data.uncompressedSize);
                    if (Number.isFinite(expectedSize) && state.uncompressedBytes + expectedSize > ZIP_LIMITS.maxUncompressedBytes) {
                        throw zipLimitError('ZIP 解壓後總容量超過 500 MB 限制');
                    }

                    const ext = normalizedPath.split('.').pop().toLowerCase();
                    if (['csv', 'xlsx', 'xls'].includes(ext)) {
                        const blob = await zipEntry.async("blob");
                        state.uncompressedBytes += blob.size;
                        if (state.uncompressedBytes > ZIP_LIMITS.maxUncompressedBytes) {
                            throw zipLimitError('ZIP 解壓後總容量超過 500 MB 限制');
                        }

                        const pathParts = normalizedPath.split('/').filter(Boolean);
                        const rawName = pathParts.pop() || 'unnamed';
                        let candidateName = rawName;
                        if (pathParts.length > 0) {
                            candidateName = `${pathParts.join('_')}_${rawName}`;
                        }

                        let finalName = candidateName;
                        let counter = 1;
                        while (filesToProcess.some(f => f.name === finalName)) {
                            const extIdx = candidateName.lastIndexOf('.');
                            if (extIdx !== -1) {
                                finalName = `${candidateName.substring(0, extIdx)}_(${counter})${candidateName.substring(extIdx)}`;
                            } else {
                                finalName = `${candidateName}_(${counter})`;
                            }
                            counter++;
                        }

                        const extractedFile = new File([blob], finalName, { type: blob.type || "application/octet-stream" });
                        filesToProcess.push(extractedFile);
                    } else if (ext === 'zip') {
                        const blob = await zipEntry.async("blob");
                        state.uncompressedBytes += blob.size;
                        if (state.uncompressedBytes > ZIP_LIMITS.maxUncompressedBytes) {
                            throw zipLimitError('ZIP 解壓後總容量超過 500 MB 限制');
                        }
                        await processZipFile(blob, state, depth + 1);
                    }
                } catch (innerErr) {
                    console.warn(`⚠️ 解析 ZIP 內檔案 [${filename}] 時發生錯誤:`, innerErr);
                    if (innerErr.code === 'ZIP_LIMIT') throw innerErr;
                    if (state && Array.isArray(state.skipped)) {
                        const label = state.zipName ? `${state.zipName} → ${filename}` : filename;
                        state.skipped.push({
                            name: label,
                            reason: "ZIP 內單檔解壓異常：" + (innerErr && innerErr.message ? innerErr.message : String(innerErr || "未知錯誤"))
                        });
                    }
                }
            }
        } catch (err) {
            console.error("⚠️ 讀取 ZIP 檔案本身失敗:", err);
            throw err;
        }
    }

    function updateFileList() {
        fileListEl.innerHTML = "";
        dropZone.classList.toggle("has-files", filesToProcess.length > 0);
        if (filesToProcess.length > 0) {
            clearAllBtn.classList.remove("hidden");
            fileListTitle.classList.remove("hidden");
            const totalBytes = filesToProcess.reduce((acc, f) => acc + (f.size || 0), 0);
            fileListTitle.textContent = `已加入 ${filesToProcess.length} 個檔案（共 ${formatSize(totalBytes)}）`;
        } else {
            clearAllBtn.classList.add("hidden");
            fileListTitle.classList.add("hidden");
        }

        filesToProcess.forEach((file, index) => {
            const ext = (file.name.split('.').pop() || '').toUpperCase();
            const badgeClass = ext === 'CSV'
                ? 'file-ext-csv'
                : ((ext === 'XLSX' || ext === 'XLS') ? 'file-ext-excel' : 'file-ext-other');
            const item = document.createElement("div");
            item.className = "file-item flex justify-between items-center gap-2";
            item.innerHTML = `
                <div class="flex items-center gap-2.5 overflow-hidden min-w-0">
                    <span class="file-ext-badge ${badgeClass}">${escapeHtml(ext || 'FILE')}</span>
                    <div class="flex flex-col min-w-0">
                        <span class="text-sm font-bold truncate text-slate-900">${escapeHtml(file.name)}</span>
                        <span class="text-xs font-semibold text-slate-500">${formatSize(file.size)}</span>
                    </div>
                </div>
                <button type="button" class="remove-btn" onclick="app.removeFile(${index})" title="移除檔案" aria-label="移除 ${escapeHtml(file.name)}">
                    <svg class="w-4 h-4 fill-current" viewBox="0 0 448 512" aria-hidden="true"><path d="M135.2 17.7C135.2 12.1 139.7 7.6 145.3 7.6l157.4 0c5.6 0 10.1 4.5 10.1 10.1l0 7.5L448 25.2c13.3 0 24 10.7 24 24s-10.7 24-24 24l-31 0 0 384c0 35.3-28.7 64-64 64L95.2 512c-35.3 0-64-28.7-64-64l0-384L0 73.2c-13.3 0-24-10.7-24-24s10.7-24 24-24l112.8 0 0-7.5zM23.2 121.2L56.7 121.2 56.7 448c0 8.8 7.2 16 16 16l304 0c8.8 0 16-7.2 16-16l0-326.8 33.5 0c8.8 0 16-7.2 16-16s-7.2-16-16-16l-33.5 0 0-7.5c0-14.1-11.4-25.5-25.5-25.5L145.3 71.9c-14.1 0-25.5 11.4-25.5 25.5l0 7.5-33.5 0c-8.8 0-16 7.2-16 16s7.2 16 16 16z"/></svg>
                </button>
            `;
            fileListEl.appendChild(item);
        });
    }

    function formatSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    function removeFile(index) {
        filesToProcess.splice(index, 1);
        updateFileList();
        updateConvertBtn();
    }

    function updateConvertBtn() {
        const count = filesToProcess.length;
        convertBtn.disabled = count === 0 || isConverting;
        if (count === 0) {
            convertBtn.textContent = "請先放入檔案";
            return;
        }
        const mode = getSelectedMode();
        const modeLabel = mode === "merged_sheets"
            ? "合併成 1 份"
            : (mode === "merged_single_sheet" ? "全部接成同一張表" : "各自存成 Excel");
        convertBtn.textContent = `開始轉檔（${modeLabel}，共 ${count} 檔）`;
    }

    // --- Web Worker Blob ---
    const workerCode = `
    async function parseData(file, allSheets = false) {
        if (file.rows) return file.rows;
        const arrayBuffer = await file.arrayBuffer();
        const data = new Uint8Array(arrayBuffer);
        
        let isBinaryExcel = false;
        if (data.length >= 4) {
            if (data[0] === 0x50 && data[1] === 0x4B) isBinaryExcel = true;
            if (data[0] === 0xD0 && data[1] === 0xCF && data[2] === 0x11 && data[3] === 0xE0) isBinaryExcel = true;
        }

        let wb;
        if (!isBinaryExcel) {
            let text = "";
            let decoded = false;

            if (data.length >= 2) {
                if (data[0] === 0xFF && data[1] === 0xFE) {
                    text = new TextDecoder('utf-16le').decode(arrayBuffer);
                    decoded = true;
                } else if (data[0] === 0xFE && data[1] === 0xFF) {
                    text = new TextDecoder('utf-16be').decode(arrayBuffer);
                    decoded = true;
                }
            }

            if (!decoded) {
                try {
                    const decoder = new TextDecoder('utf-8', { fatal: true });
                    text = decoder.decode(arrayBuffer);
                } catch (e) {
                    const decoder = new TextDecoder('big5');
                    text = decoder.decode(arrayBuffer);
                }
            }
            wb = XLSX.read(text, { type: 'string' });
        } else {
            wb = XLSX.read(data, { type: 'array' });
        }
        
        const sheets = wb.SheetNames.map(name => ({
            name,
            rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "" })
        }));
        return allSheets ? sheets : (sheets[0] ? sheets[0].rows : []);
    }

    // 合併模式將每個來源工作表獨立處理，檔名仍保留供銀行辨識。
    async function expandWorksheets(files, errors) {
        const expanded = [];
        for (const file of files) {
            try {
                const sheets = await parseData(file, true);
                for (const sheet of sheets) {
                    if (sheet.rows.length) expanded.push({ name: file.name, rows: sheet.rows, sourceSheet: sheets.length > 1 ? sheet.name : '' });
                }
            } catch (err) {
                errors.push('讀取檔案 ' + file.name + ' 時發生錯誤: ' + err.message);
            }
        }
        return expanded;
    }

    function isCurrencyHeader(header) {
        return typeof header === 'string' && /(?:金額|餘額|結餘|存入|支出|交易額|匯款額|付款額|收款額)/.test(header);
    }

    function getCurrencyColumnIndexes(headers) {
        if (!Array.isArray(headers)) return new Set();
        return new Set(headers.reduce((indexes, header, index) => {
            if (isCurrencyHeader(header)) indexes.push(index);
            return indexes;
        }, []));
    }

    function cleanData(rows, config) {
        if (!rows || !Array.isArray(rows) || rows.length === 0) return [];
        if (!config.stripCurrency) return rows;
        const currencyColumns = getCurrencyColumnIndexes(rows[0]);
        return rows.map((row, rowIndex) => {
            if (rowIndex === 0) return row;
            return row.map((cell, columnIndex) => {
                if (currencyColumns.has(columnIndex) && typeof cell === 'string') {
                    let cleaned = cell.replace(/[$,]/g, '');
                    if (/^-?\\d+\\.0+$/.test(cleaned)) cleaned = cleaned.replace(/\\.0+$/, '');
                    return cleaned;
                }
                return cell;
            });
        });
    }

    function isAccountOpenerData(rows) {
        if (!rows || rows.length === 0) return false;
        const headers = rows[0];
        if (!Array.isArray(headers)) return false;
        const targetHeaders = ['身分證統一編號', '開戶行庫分行簡稱代碼', '存款種類', '戶名', '帳號', '開戶日', '資料提供日'];
        let matchCount = 0;
        targetHeaders.forEach(target => {
            if (headers.some(h => typeof h === 'string' && h.includes(target))) matchCount++;
        });
        return matchCount >= 4;
    }

    function alignAccountOpenerRows(cleanedRows, filename) {
        if (!cleanedRows || cleanedRows.length === 0) return { headers: [], rows: [] };
        const headers = cleanedRows[0];
        const data = cleanedRows.slice(1);
        
        const standardHeaders = [
            '身分證統一編號', '開戶行庫分行簡稱代碼', '存款種類', '幣別', '戶名', 
            '住家電話', '行動電話', '戶籍地址', '通訊地址', '帳號', 
            '帳戶餘額', '開戶日', '資料提供日', '開戶行總分支機構代碼', '開戶機構'
        ];
        
        const getIdx = (key) => headers.findIndex(h => typeof h === 'string' && h.includes(key));
        const idx = {
            id: getIdx('身分證統一編號'), bank: getIdx('開戶行庫分行簡稱代碼'), type: getIdx('存款種類'),
            currency: getIdx('幣別'), name: getIdx('戶名'), homePhone: getIdx('住家電話'),
            cellPhone: getIdx('行動電話'), resAddress: getIdx('戶籍地址'), comAddress: getIdx('通訊地址'),
            account: getIdx('帳號'), balance: headers.findIndex(h => typeof h === 'string' && (h.includes('帳戶餘額') || h.includes('帳戶結餘'))),
            openDate: getIdx('開戶日'), infoDate: getIdx('資料提供日'), branchCode: getIdx('開戶行總分支機構代碼')
        };
        
        let bankName = "未知機構";
        const fn = filename.toLowerCase();
        if (fn.includes("reply") && fn.includes("050")) bankName = "臺灣企銀";
        else if (fn.includes("reply") && fn.includes("013")) bankName = "國泰世華";
        else if (fn.includes("reply") && fn.includes("812")) bankName = "台新銀行";
        else if (fn.includes("reply") && fn.includes("822")) bankName = "中國信託";
        else if (fn.includes("reply") && fn.includes("007")) bankName = "第一銀行";
        else if (fn.includes("reply") && fn.includes("807")) bankName = "永豐銀行";
        else if (fn.includes("reply") && fn.includes("021")) bankName = "花旗銀行";
        else if (fn.includes("reply") && fn.includes("009")) bankName = "彰化銀行";
        else if (fn.includes("reply") && fn.includes("008")) bankName = "華南銀行";
        else if (fn.includes("reply") && fn.includes("004")) bankName = "臺灣銀行";
        else if (fn.includes("reply") && fn.includes("005")) bankName = "土地銀行";
        else if (fn.includes("reply") && fn.includes("006")) bankName = "合作金庫";
        else if (fn.includes("reply") && fn.includes("012")) bankName = "台北富邦";
        else if (fn.includes("reply") && fn.includes("808")) bankName = "玉山銀行";
        else if (fn.includes("reply") && fn.includes("803")) bankName = "聯邦銀行";
        else if (fn.includes("psact")) bankName = "中華郵政";
        else if (fn.includes("pstrn")) bankName = "中華郵政";
        else {
            const match = filename.match(/_(004|005|006|007|008|009|011|012|013|017|021|050|053|054|081|102|103|700|803|805|806|807|808|809|812|822)_/);
            if (match) {
                const bankCodes = {
                    "004": "臺灣銀行", "005": "土地銀行", "006": "合作金庫", "007": "第一銀行", "008": "華南銀行",
                    "009": "彰化銀行", "012": "台北富邦", "013": "國泰世華", "017": "兆豐銀行", "021": "花旗銀行",
                    "050": "臺灣企銀", "053": "台中銀行", "054": "京城銀行", "081": "匯豐銀行", "700": "中華郵政",
                    "803": "聯邦銀行", "807": "永豐銀行", "808": "玉山銀行", "812": "台新銀行", "822": "中國信託"
                };
                bankName = bankCodes[match[1]] || "銀行_" + match[1];
            } else {
                const knownBanks = ["臺灣銀行", "台銀", "土地銀行", "土銀", "合作金庫", "合庫", "第一銀行", "一銀", "華南銀行", "華銀", 
                                     "彰化銀行", "彰銀", "台北富邦", "富邦", "國泰世華", "國泰", "兆豐", "花旗", "臺灣企銀", "台企", 
                                     "中華郵政", "郵局", "聯邦", "永豐", "玉山", "台新", "中國信託", "中信"];
                for (const kb of knownBanks) {
                    if (filename.includes(kb)) {
                        bankName = kb;
                        break;
                    }
                }
                if (bankName === "未知機構") {
                    const cleanedName = filename.replace(/\\.(csv|xlsx|xls|zip)/i, "").replace(/reply-/i, "").split("_")[0];
                    bankName = cleanedName || "未知機構";
                }
            }
        }
        
        const alignedData = data.map(row => {
            const newRow = new Array(standardHeaders.length).fill('');
            newRow[0] = idx.id !== -1 ? String(row[idx.id] || '').trim() : '';
            newRow[1] = idx.bank !== -1 ? String(row[idx.bank] || '').trim() : '';
            newRow[2] = idx.type !== -1 ? String(row[idx.type] || '').trim() : '';
            newRow[3] = idx.currency !== -1 ? String(row[idx.currency] || '').trim() : '';
            newRow[4] = idx.name !== -1 ? String(row[idx.name] || '').trim() : '';
            newRow[5] = idx.homePhone !== -1 ? String(row[idx.homePhone] || '').trim() : '';
            newRow[6] = idx.cellPhone !== -1 ? String(row[idx.cellPhone] || '').trim() : '';
            newRow[7] = idx.resAddress !== -1 ? String(row[idx.resAddress] || '').trim() : '';
            newRow[8] = idx.comAddress !== -1 ? String(row[idx.comAddress] || '').trim() : '';
            newRow[9] = idx.account !== -1 ? String(row[idx.account] || '').trim() : '';
            newRow[10] = idx.balance !== -1 ? String(row[idx.balance] || '').trim() : '';
            newRow[11] = idx.openDate !== -1 ? String(row[idx.openDate] || '').trim() : '';
            newRow[12] = idx.infoDate !== -1 ? String(row[idx.infoDate] || '').trim() : '';
            newRow[13] = idx.branchCode !== -1 ? String(row[idx.branchCode] || '').trim() : '';
            newRow[14] = bankName;
            return newRow;
        });
        
        return { headers: standardHeaders, rows: alignedData };
    }

    function getHeaderFingerprint(headers) {
        if (!headers || !Array.isArray(headers)) return '資料明細';
        const has = (keys) => headers.some(h => typeof h === 'string' && keys.some(k => h.includes(k)));
        if (has(['登入IP', '登入PORT', '登入時間', 'IP位置'])) return 'IP紀錄';
        if (has(['支出金額', '存入金額', '交易摘要', '餘額', '對造'])) return '交易明細';
        if (has(['戶籍地址', '通訊地址', '身分證統一編號'])) return '基本資料';
        if (has(['卡號', '刷卡', '消費', '授權碼'])) return '信用卡明細';
        return '資料表';
    }

    function getShortBankName(filename) {
        const fn = filename.toLowerCase();
        if (fn.includes("psact") || fn.includes("pstrn") || fn.includes("郵局")) return "郵局";
        if (fn.includes("822") || fn.includes("中信") || fn.includes("中國信託")) return "中信";
        if (fn.includes("013") || fn.includes("國泰")) return "國泰";
        if (fn.includes("808") || fn.includes("玉山")) return "玉山";
        if (fn.includes("812") || fn.includes("台新")) return "台新";
        if (fn.includes("803") || fn.includes("聯邦")) return "聯邦";
        if (fn.includes("050") || fn.includes("台企") || fn.includes("臺灣企銀")) return "台企";
        if (fn.includes("007") || fn.includes("一銀") || fn.includes("第一銀行")) return "一銀";
        if (fn.includes("008") || fn.includes("華銀") || fn.includes("華南")) return "華南";
        if (fn.includes("009") || fn.includes("彰銀") || fn.includes("彰化")) return "彰化";
        if (fn.includes("006") || fn.includes("合庫") || fn.includes("合作金庫")) return "合庫";
        if (fn.includes("012") || fn.includes("富邦") || fn.includes("台北富邦")) return "富邦";
        if (fn.includes("004") || fn.includes("台銀") || fn.includes("臺灣銀行")) return "台銀";
        if (fn.includes("005") || fn.includes("土銀") || fn.includes("土地銀行")) return "土銀";
        if (fn.includes("807") || fn.includes("永豐")) return "永豐";
        return "";
    }

    function generateAccountOpenerDashboard(allRows) {
        if (!allRows || allRows.length < 2) return allRows;
        const headers = allRows[0];
        const data = allRows.slice(1);
        const getIdx = (key) => headers.findIndex(h => typeof h === 'string' && h.includes(key));
        const idx = {
            id: getIdx('身分證統一編號'), bank: getIdx('開戶行庫分行簡稱代碼'), type: getIdx('存款種類'),
            currency: getIdx('幣別'), name: getIdx('戶名'), homePhone: getIdx('住家電話'),
            cellPhone: getIdx('行動電話'), resAddress: getIdx('戶籍地址'), comAddress: getIdx('通訊地址'),
            account: getIdx('帳號'), balance: getIdx('帳戶餘額'), openDate: getIdx('開戶日'),
            infoDate: getIdx('資料提供日'), branchCode: getIdx('開戶行總分支機構代碼'),
            bankName: getIdx('開戶機構')
        };

        const grouped = {};
        data.forEach(row => {
            const id = row[idx.id] || '未知';
            if (!grouped[id]) grouped[id] = [];
            grouped[id].push(row);
        });

        let finalRows = [];
        Object.keys(grouped).forEach(id => {
            const personRows = grouped[id];
            const firstRow = personRows[0];
            const name = firstRow[idx.name] || '';

            finalRows.push(["【開戶人：" + name + "】"]);
            finalRows.push(['查詢身分證字號', id]);
            finalRows.push(['資料類別', '欄位名稱', '資料內容']);
            finalRows.push(['基本資料', '戶名', name]);
            finalRows.push(['', '身分證統一編號', id]);
            finalRows.push(['', '住家電話', firstRow[idx.homePhone] || '']);
            finalRows.push(['', '行動電話', firstRow[idx.cellPhone] || '']);
            finalRows.push(['聯絡地址', '戶籍地址', firstRow[idx.resAddress] || '']);
            finalRows.push(['', '通訊地址', firstRow[idx.comAddress] || '']);
            finalRows.push([]);

            const branchCodeVal = firstRow[idx.branchCode] || '';
            finalRows.push(['【名下帳戶】', '開戶行總分支機構代碼', branchCodeVal]);
            finalRows.push(['開戶機構', '銀行代碼', '帳號', '存款種類', '幣別', '帳戶餘額', '開戶日', '資料提供日']);
            
            personRows.forEach(row => {
                finalRows.push([
                    row[idx.bankName] || '', row[idx.bank] || '', row[idx.account] || '', row[idx.type] || '', row[idx.currency] || '',
                    row[idx.balance] || '', row[idx.openDate] || '', row[idx.infoDate] || ''
                ]);
            });
            finalRows.push([]);
            finalRows.push([]);
        });

        const finalHeaders = [...headers];
        finalRows.push(['【原始資料】']);
        finalRows.push(finalHeaders);
        finalRows = finalRows.concat(data);
        return finalRows;
    }

    function applyExcelCellFormatting(ws, config) {
        if (!ws || !ws['!ref']) return;
        const range = XLSX.utils.decode_range(ws['!ref']);
        const headers = [];
        for (let C = range.s.c; C <= range.e.c; ++C) {
            const headerCell = ws[XLSX.utils.encode_cell({ c: C, r: range.s.r })];
            headers[C] = headerCell ? headerCell.v : '';
        }
        const currencyColumns = getCurrencyColumnIndexes(headers);
        for (let R = range.s.r; R <= range.e.r; ++R) {
            for (let C = range.s.c; C <= range.e.c; ++C) {
                const cell_address = { c: C, r: R };
                const cell_ref = XLSX.utils.encode_cell(cell_address);
                const cell = ws[cell_ref];
                if (!cell) continue;
                if (config.cellType === 'text') {
                    cell.t = 's';
                    cell.v = String(cell.v);
                    cell.z = '@';
                } else if (config.cellType === 'number' && R !== range.s.r && currencyColumns.has(C)) {
                    const normalized = typeof cell.v === 'string' ? cell.v.trim().replace(/[$,]/g, '') : '';
                    if (/^-?(?:\\d+|\\d*\\.\\d+)$/.test(normalized)) {
                        cell.t = 'n';
                        cell.v = Number(normalized);
                    }
                }
            }
        }
    }

    function applyGroupBorders(ws, dashboardRows) {
        if (!ws || !ws['!ref']) return;
        let groupStarts = [];
        for (let i = 0; i < dashboardRows.length; i++) {
            const firstCol = dashboardRows[i][0];
            if (typeof firstCol === 'string' && firstCol.startsWith('【開戶人：')) groupStarts.push(i);
            if (typeof firstCol === 'string' && firstCol.startsWith('【原始資料】')) groupStarts.push(i);
        }
        for (let g = 0; g < groupStarts.length - 1; g++) {
            const startRow = groupStarts[g];
            const endRow = groupStarts[g+1] - 2; 
            const maxCol = 7; 
            for (let r = startRow; r <= endRow; r++) {
                for (let c = 0; c <= maxCol; c++) {
                    const cellRef = XLSX.utils.encode_cell({ r: r, c: c });
                    if (!ws[cellRef]) ws[cellRef] = { t: 's', v: '' };
                    const cell = ws[cellRef];
                    if (!cell.s) cell.s = {};
                    if (!cell.s.border) cell.s.border = {};
                    const thick = { style: 'thick', color: { rgb: "000000" } };
                    if (r === startRow) cell.s.border.top = thick;
                    if (r === endRow) cell.s.border.bottom = thick;
                    if (c === 0) cell.s.border.left = thick;
                    if (c === maxCol) cell.s.border.right = thick;
                }
            }
        }
    }

    function saveMergedFile(wb, config) {
        let filename = "";
        if (config.customFilename) {
            filename = config.customFilename + ".xlsx";
        } else {
            const now = new Date();
            const yy = (now.getFullYear() - 1911).toString().padStart(3, '0');
            const mm = (now.getMonth() + 1).toString().padStart(2, '0');
            const dd = now.getDate().toString().padStart(2, '0');
            filename = yy + mm + dd + "_Merged_Report.xlsx";
        }
        let u8 = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
        self.postMessage({ type: 'download', filename: filename, data: u8 });
        return filename;
    }

    async function processIndividual(files, config) {
        const errors = [];
        const outputs = [];
        let succeeded = 0;
        let rowCount = 0;
        for (let i = 0; i < files.length; i++) {
            self.postMessage({
                type: 'progress',
                current: i + 1,
                total: files.length,
                filename: files[i].name,
                stage: '各自轉檔'
            });
            try {
                const file = files[i];
                const sheets = await parseData(file, true);
                const wb = XLSX.utils.book_new();
                for (const sheet of sheets) {
                    const cleanedRows = cleanData(sheet.rows, config);
                    if (!cleanedRows.length) {
                        XLSX.utils.book_append_sheet(wb, {}, sheet.name);
                        continue;
                    }
                    rowCount += Math.max(0, cleanedRows.length - 1);
                    const headers = cleanedRows[0];
                    const typeName = getHeaderFingerprint(headers);
                
                    const nameIdx = headers.findIndex(h => typeof h === 'string' && (h.includes('戶名') || h.includes('姓名')));
                    let nameFromData = "";
                    if (nameIdx !== -1 && cleanedRows.length > 1) nameFromData = String(cleanedRows[1][nameIdx]).trim();
                
                    let sheetName = nameFromData ? (nameFromData + "_" + typeName) : typeName;
                    if (sheets.length > 1) sheetName = sheet.name;
                    sheetName = sheetName.replace(/[\\\\:\\/?*\\[\\]]/g, "_").substring(0, 31);
                
                    const ws = XLSX.utils.aoa_to_sheet(cleanedRows);
                    applyExcelCellFormatting(ws, config);
                    XLSX.utils.book_append_sheet(wb, ws, sheetName);
                }
                let outName = file.name.replace(/\\.(csv|xlsx|xls)$/i, ".xlsx");
                if (config.customFilename) outName = config.customFilename + "_" + (i + 1) + ".xlsx";
                
                let u8 = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
                self.postMessage({ type: 'download', filename: outName, data: u8 });
                outputs.push(outName);
                succeeded++;
            } catch (err) {
                errors.push("產出檔案 " + files[i].name + " 時發生錯誤: " + err.message);
            }
        }
        return { errors: errors, total: files.length, succeeded: succeeded, rowCount: rowCount, outputs: outputs };
    }

    async function processMergedSheets(files, config) {
        const wb = XLSX.utils.book_new();
        let accountOpenerRows = [];
        const idToNameMap = {};
        const accountToNameMap = new Map();
        const allFileData = [];
        const errors = [];
        files = await expandWorksheets(files, errors);
        const expandErrorCount = errors.length;
        const totalUnits = files.length + expandErrorCount;
        let succeeded = 0;
        let rowCount = 0;
        
        const bankCodes = {
            "004": "台銀", "005": "土銀", "006": "合庫", "007": "一銀", "008": "華南",
            "009": "彰銀", "011": "上海", "012": "富邦", "013": "國泰", "017": "兆豐",
            "021": "花旗", "039": "澳盛", "048": "王道", "050": "台企", "052": "渣打",
            "053": "台中", "054": "京城", "081": "匯豐", "102": "華泰", "103": "新光",
            "108": "陽信", "118": "板信", "147": "三信", "700": "郵局", "803": "聯邦",
            "805": "遠東", "806": "元大", "807": "永豐", "808": "玉山", "809": "凱基",
            "812": "台新", "815": "日盛", "816": "安泰", "822": "中信"
        };

        function bankForRow(headers, row, file) {
            const branchIdx = headers.findIndex(h => typeof h === 'string' &&
                (h.includes('總分支機構代碼') || h.includes('開戶行庫分行簡稱代碼')));
            const code = branchIdx === -1 ? '' : String(row[branchIdx] || '').trim().substring(0, 3);
            return bankCodes[code] || getShortBankName(file.name);
        }

        for (let i = 0; i < files.length; i++) {
            self.postMessage({
                type: 'progress',
                current: i + 1,
                total: files.length,
                filename: files[i].name,
                stage: '整理中'
            });
            try {
                const file = files[i];
                const rows = await parseData(file);
                const cleanedRows = cleanData(rows, config);
                allFileData.push({ cleanedRows, file });

                if (cleanedRows.length > 1) {
                    const headers = cleanedRows[0];
                    const nameIdx = headers.findIndex(h => typeof h === 'string' && (h.includes('戶名') || h.includes('姓名')));
                    const idIdx = headers.findIndex(h => typeof h === 'string' && (h.includes('身分證') || h.includes('證號')));
                    const accIdx = headers.findIndex(h => typeof h === 'string' && h.includes('帳號'));
                    
                    cleanedRows.slice(1).forEach(row => {
                        const id = String(row[idIdx] || '').trim();
                        const name = String(row[nameIdx] || '').trim();
                        const acc = String(row[accIdx] || '').trim().replace(/[-]/g, '');
                        const bank = bankForRow(headers, row, file);
                        
                        if (id && name && !idToNameMap[id]) {
                            idToNameMap[id] = name;
                        }
                        if (acc && bank && name) {
                            const key = bank + ':' + acc;
                            // 同一銀行帳號若出現不同戶名，保留衝突狀態，不採最後一筆覆蓋。
                            if (!accountToNameMap.has(key)) accountToNameMap.set(key, name);
                            else if (accountToNameMap.get(key) !== name) accountToNameMap.set(key, null);
                        }
                    });
                }
            } catch (err) {
                errors.push("預掃描檔案 " + files[i].name + " 時發生錯誤: " + err.message);
            }
        }

        for (let i = 0; i < allFileData.length; i++) {
            self.postMessage({
                type: 'progress',
                current: i + 1,
                total: allFileData.length,
                filename: allFileData[i].file.name,
                stage: '建立分頁'
            });
            try {
                const { cleanedRows, file } = allFileData[i];
                rowCount += Math.max(0, cleanedRows.length - 1);
                if (isAccountOpenerData(cleanedRows)) {
                    const aligned = alignAccountOpenerRows(cleanedRows, file.name);
                    if (accountOpenerRows.length === 0) {
                        accountOpenerRows = [aligned.headers].concat(aligned.rows);
                    } else {
                        accountOpenerRows = accountOpenerRows.concat(aligned.rows);
                    }
                    succeeded++;
                    continue;
                }

                const headers = cleanedRows[0];
                const typeName = getHeaderFingerprint(headers);
                
                const nameIdx = headers.findIndex(h => typeof h === 'string' && (h.includes('戶名') || h.includes('姓名')));
                const idIdx = headers.findIndex(h => typeof h === 'string' && (h.includes('身分證') || h.includes('證號')));
                const accIdx = headers.findIndex(h => typeof h === 'string' && h.includes('帳號'));
                
                let accNum = "";
                if (accIdx !== -1 && cleanedRows.length > 1) {
                    accNum = String(cleanedRows[1][accIdx]).trim().replace(/[-]/g, '');
                }
                
                let nameFromData = "";
                const bankShort = bankForRow(headers, cleanedRows[1] || [], file);
                if (accNum && bankShort && accountToNameMap.get(bankShort + ':' + accNum)) {
                    nameFromData = accountToNameMap.get(bankShort + ':' + accNum);
                }
                if (!nameFromData && nameIdx !== -1 && cleanedRows.length > 1) {
                    nameFromData = String(cleanedRows[1][nameIdx]).trim();
                }
                if (!nameFromData && idIdx !== -1 && cleanedRows.length > 1) {
                    const id = String(cleanedRows[1][idIdx]).trim();
                    if (idToNameMap[id]) nameFromData = idToNameMap[id];
                }
                
                
                let accSuffix = "";
                if (accNum && accNum.length >= 4) {
                    accSuffix = accNum.substring(accNum.length - 4);
                }
                
                let sheetName = "";
                let namePart = nameFromData || "未知";
                
                let detailPart = "";
                if (bankShort && accSuffix) {
                    detailPart = bankShort + accSuffix;
                } else if (bankShort) {
                    detailPart = bankShort;
                } else if (accSuffix) {
                    detailPart = accSuffix;
                }
                
                if (detailPart) {
                    sheetName = namePart + "_" + detailPart + "_" + typeName;
                } else {
                    sheetName = namePart + "_" + typeName;
                }

                if (config.sheetPrefix) sheetName = config.sheetPrefix + sheetName;
                if (file.sourceSheet) sheetName += '_' + file.sourceSheet;
                sheetName = sheetName.replace(/[\\\\:\\/?*\\[\\]]/g, "_");
                if (sheetName.length > 31) sheetName = sheetName.substring(0, 31);

                let finalSheetName = sheetName;
                let suffix = 1;
                while (wb.SheetNames.includes(finalSheetName)) {
                    let suffixStr = "(" + suffix + ")";
                    finalSheetName = sheetName.substring(0, 31 - suffixStr.length) + suffixStr;
                    suffix++;
                }

                const ws = XLSX.utils.aoa_to_sheet(cleanedRows);
                applyExcelCellFormatting(ws, config);
                XLSX.utils.book_append_sheet(wb, ws, finalSheetName);
                succeeded++;
            } catch (err) {
                const failName = (allFileData[i] && allFileData[i].file && allFileData[i].file.name) || ("第 " + (i + 1) + " 檔");
                errors.push("合併分頁 [" + failName + "] 時發生錯誤: " + err.message);
            }
        }

        if (accountOpenerRows.length > 0) {
            const dashboardRows = generateAccountOpenerDashboard(accountOpenerRows);
            const ws = XLSX.utils.aoa_to_sheet(dashboardRows);
            applyExcelCellFormatting(ws, config);
            applyGroupBorders(ws, dashboardRows); 
            XLSX.utils.book_append_sheet(wb, ws, "開戶人");
            const sheetNames = wb.SheetNames;
            const lastSheet = sheetNames.pop();
            sheetNames.unshift(lastSheet);
            wb.SheetNames = sheetNames;
        }
        const savedName = saveMergedFile(wb, config);
        return { errors: errors, total: totalUnits, succeeded: succeeded, rowCount: rowCount, outputs: [savedName] };
    }

    async function processMergedSingleSheet(files, config) {
        const wb = XLSX.utils.book_new();
        let combinedRows = [];
        let firstFileHeader = [];
        const errors = [];
        files = await expandWorksheets(files, errors);
        const expandErrorCount = errors.length;
        const totalUnits = files.length + expandErrorCount;
        let succeeded = 0;

        for (let i = 0; i < files.length; i++) {
            self.postMessage({
                type: 'progress',
                current: i + 1,
                total: files.length,
                filename: files[i].name,
                stage: '合併中'
            });
            try {
                const file = files[i];
                const rows = await parseData(file);
                if (rows.length === 0) {
                    succeeded++;
                    continue;
                }
                let dataRows = [];
                let headerSkipped = false;
                if (i === 0) {
                    dataRows = rows;
                    firstFileHeader = rows[0]; 
                } else {
                    if (rows.length > 0) {
                        if (JSON.stringify(rows[0]) === JSON.stringify(firstFileHeader)) {
                            dataRows = rows.slice(1);
                            headerSkipped = true;
                        } else {
                            dataRows = rows; 
                        }
                    }
                }
                // 已略過重複標題列時，補回標題交給清理函式辨識金額欄，再移除；否則第二個檔案之後的金額不會被清除。
                const cleanedRows = headerSkipped
                    ? cleanData([firstFileHeader].concat(dataRows), config).slice(1)
                    : cleanData(dataRows, config);
                combinedRows = combinedRows.concat(cleanedRows);
                succeeded++;
            } catch (err) {
                const failName = (files[i] && files[i].name) || ("第 " + (i + 1) + " 檔");
                errors.push("合併單頁 [" + failName + "] 時發生錯誤: " + err.message);
            }
        }

        const outputs = [];
        if (combinedRows.length > 0) {
            const ws = XLSX.utils.aoa_to_sheet(combinedRows);
            applyExcelCellFormatting(ws, config);
            XLSX.utils.book_append_sheet(wb, ws, "合併彙總");
            outputs.push(saveMergedFile(wb, config));
        }
        return { errors: errors, total: totalUnits, succeeded: succeeded, rowCount: Math.max(0, combinedRows.length - 1), outputs: outputs };
    }

    self.onmessage = async function(e) {
        const { files, mode, config } = e.data;
        try {
            let result = { errors: [], total: files.length, succeeded: 0, rowCount: 0, outputs: [] };
            if (mode === "individual") {
                result = await processIndividual(files, config);
            } else if (mode === "merged_sheets") {
                result = await processMergedSheets(files, config);
            } else if (mode === "merged_single_sheet") {
                result = await processMergedSingleSheet(files, config);
            } else {
                throw new Error('不支援的轉檔模式');
            }
            self.postMessage({
                type: 'done',
                errors: result.errors,
                total: result.total,
                succeeded: result.succeeded,
                rowCount: result.rowCount || 0,
                outputs: result.outputs || []
            });
        } catch (err) {
            self.postMessage({ type: 'error', error: err.message });
        }
    };
    `;

    let workerInstance = null;
    function getWorker() {
        if (!workerInstance) {
            if (typeof window.XLSX_WORKER_SOURCE !== 'string') {
                throw new Error('本機 XLSX 元件未載入，請確認離線包完整後再試。');
            }
            // 將內附套件直接放入 Blob，避免 file:// 與子目錄網址的載入限制。
            const blob = new Blob([window.XLSX_WORKER_SOURCE, '\n', workerCode], { type: 'application/javascript' });
            const workerUrl = URL.createObjectURL(blob);
            workerInstance = new Worker(workerUrl);
            URL.revokeObjectURL(workerUrl);
            
            workerInstance.onmessage = (e) => {
                if (e.data.type === 'download') {
                    const blob = new Blob([e.data.data], { type: 'application/octet-stream' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = e.data.filename;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                } else if (e.data.type === 'progress') {
                    const stage = e.data.stage ? `${e.data.stage}：` : '';
                    const pct = e.data.total > 0 ? Math.round((e.data.current / e.data.total) * 100) : 0;
                    updateLoadingStatus(
                        `正在轉檔（第 ${e.data.current} / ${e.data.total} 檔）`,
                        `${stage}${e.data.filename || '處理中...'}`,
                        pct,
                        true
                    );
                } else if (e.data.type === 'done') {
                    const errors = Array.isArray(e.data.errors) ? e.data.errors : [];
                    const total = typeof e.data.total === 'number' ? e.data.total : lastConvertTotal;
                    const failed = errors.length;
                    const succeeded = typeof e.data.succeeded === 'number'
                        ? e.data.succeeded
                        : Math.max(0, total - failed);
                    const rowCount = typeof e.data.rowCount === 'number' ? e.data.rowCount : 0;
                    const outputs = Array.isArray(e.data.outputs) ? e.data.outputs : [];
                    if (failed > 0) {
                        renderConvertFailureReport(total, succeeded, errors);
                        showToast(`轉檔完成：成功 ${succeeded} 檔，失敗 ${failed} 檔（明細顯示在下方）`, "error");
                    } else {
                        renderConvertSuccessReport(total, succeeded, rowCount, outputs);
                        showToast(`轉檔完成！共處理 ${succeeded} 個檔案。`, "success");
                    }
                    finishConvert();
                } else if (e.data.type === 'error') {
                    renderConvertFailureReport(lastConvertTotal, 0, [e.data.error || '未知錯誤']);
                    showToast("轉檔發生錯誤：" + e.data.error, "error");
                    finishConvert();
                }
            };
            
            workerInstance.onerror = (err) => {
                renderConvertFailureReport(lastConvertTotal, 0, [err.message || '背景作業異常']);
                showToast("背景作業發生錯誤：" + err.message, "error");
                finishConvert();
            };
        }
        return workerInstance;
    }

    function cancelConvert() {
        if (!isConverting) return;
        if (workerInstance) {
            workerInstance.terminate();
            workerInstance = null;
        }
        finishConvert();
        showToast("已取消轉檔", "info");
    }

    function finishConvert() {
        isConverting = false;
        updateConvertBtn();
        loadingOverlay.style.display = 'none';
        updateLoadingStatus("正在轉檔中...", "正在讀取與整理檔案，請稍候。", 0, false);
    }

    async function handleConvert() {
        if (filesToProcess.length === 0 || isConverting) return;

        const mode = getSelectedMode();
        lastConvertTotal = filesToProcess.length;
        isConverting = true;
        clearConvertReport();
        updateConvertBtn();
        updateLoadingStatus(
            `正在轉檔（第 0 / ${filesToProcess.length} 檔）`,
            `準備處理共 ${filesToProcess.length} 個檔案，請稍候。`,
            5,
            true
        );
        loadingOverlay.style.display = 'flex';
        
        try {
            const worker = getWorker();
            worker.postMessage({
                files: filesToProcess,
                mode: mode,
                config: CONFIG
            });
        } catch (err) {
            console.error(err);
            showToast("無法啟動轉檔功能：" + err.message, "error");
            finishConvert();
        }
    }

    return {
        init: init,
        removeFile: removeFile
    };
})();

document.addEventListener("DOMContentLoaded", app.init);
