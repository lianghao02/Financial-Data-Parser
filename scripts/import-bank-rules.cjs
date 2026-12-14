'use strict';
/**
 * 將「各金融機構（銀行、農漁會及信用合作社）實體存款帳戶碼數一覽表.ods」
 * 轉換為本機離線靜態資料檔 js/bank-rules.js（供主畫面查詢彈窗與 Web Worker 共用）。
 *
 * 用法：
 *   node scripts/import-bank-rules.cjs "<path-to-ods>"
 */
const fs = require('fs');
const path = require('path');
const { createWorker } = require('../tests/harness');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT, 'js', 'bank-rules.js');

// 保留既有銀行簡稱習慣，避免既有分頁命名與歸戶行為改變。
const KNOWN_BANK_SHORTS = {
    '004': '台銀', '005': '土銀', '006': '合庫', '007': '一銀', '008': '華南',
    '009': '彰銀', '011': '上海', '012': '富邦', '013': '國泰', '016': '高雄銀',
    '017': '兆豐', '018': '農業金庫', '048': '王道', '050': '台企', '052': '渣打',
    '053': '台中', '054': '京城', '081': '匯豐', '101': '瑞興', '102': '華泰',
    '103': '新光', '108': '陽信', '118': '板信', '147': '三信', '700': '郵局',
    '803': '聯邦', '805': '遠東', '806': '元大', '807': '永豐', '808': '玉山',
    '809': '凱基', '810': '星展', '812': '台新', '816': '安泰', '822': '中信',
    '823': '將來', '824': '連線', '826': '樂天'
};

// 已整併或歷史銀行代碼（僅供舊調閱檔辨識名稱，不計入現行 372 家查詢列表）。
const LEGACY_BANK_NAMES = {
    '021': { name: '花旗銀行', shortName: '花旗' },
    '039': { name: '澳盛銀行', shortName: '澳盛' },
    '815': { name: '日盛銀行', shortName: '日盛' }
};

function cleanText(val) {
    return String(val || '').replace(/\r\n/g, '\n').trim();
}

function deriveShortName(code3, name, category) {
    if (KNOWN_BANK_SHORTS[code3]) return KNOWN_BANK_SHORTS[code3];
    if (category === '信用合作社') {
        return name
            .replace(/^(有限責任|保證責任)/, '')
            .replace(/信用合作社$/, '信合社')
            .replace(/^新北市/, '')
            .replace(/^台北市/, '台北')
            .replace(/^彰化縣/, '彰化')
            .replace(/^嘉義市/, '嘉義')
            .replace(/^澎湖縣/, '澎湖')
            .replace(/^金門縣/, '金門');
    }
    if (category.startsWith('農漁會')) {
        return name
            .replace(/信用部本會$/, '')
            .replace(/本會$/, '')
            .replace(/區漁會$/, '漁會')
            .replace(/(區|鄉|鎮|市|地區)農會$/, '農會');
    }
    return name.replace(/(商業銀行|商銀|國際商銀|國際|銀行)$/, '') || name;
}

function parseBankRule(lengthRaw, noteRaw) {
    const raw = cleanText(lengthRaw);
    const note = cleanText(noteRaw);
    const altLengths = [];

    // 備註若有定期存款帳戶 16 碼等額外合法碼數，納入驗證不誤報。
    const altMatches = note.match(/(\d+)\s*[碼位]/g) || [];
    for (const m of altMatches) {
        const num = parseInt(m, 10);
        if (num >= 8 && num <= 20 && !altLengths.includes(num)) altLengths.push(num);
    }

    if (/以內/.test(raw)) {
        const maxNum = parseInt((raw.match(/(\d+)/) || [])[1], 10) || 14;
        return {
            lengths: [],
            minLength: 1,
            maxLength: maxNum,
            altLengths,
            padTarget: null,
            lengthText: `${maxNum}碼以內`
        };
    }

    const nums = (raw.match(/\d+/g) || []).map(n => parseInt(n, 10)).filter(n => n >= 6 && n <= 20);
    const uniqueNums = Array.from(new Set(nums)).sort((a, b) => a - b);
    const isSingle = uniqueNums.length === 1;
    return {
        lengths: uniqueNums,
        minLength: null,
        maxLength: null,
        altLengths: altLengths.filter(n => !uniqueNums.includes(n)),
        padTarget: isSingle ? uniqueNums[0] : null,
        lengthText: isSingle ? `${uniqueNums[0]}碼` : uniqueNums.map(n => `${n}碼`).join('或')
    };
}

function parseCreditCoopRule(rawText, inheritedRule) {
    const text = cleanText(rawText);
    if (!text) return inheritedRule;

    // 第一列共用文字：「13家帳號統一為14碼，若未達14碼則不足則右靠左補0...」
    if (/13家帳號統一為14碼/.test(text)) {
        return {
            lengths: [14],
            minLength: null,
            maxLength: null,
            altLengths: [],
            padTarget: 14,
            lengthText: '14碼',
            note: ''
        };
    }

    const numMatch = text.match(/(\d+)\s*[位碼]/);
    const len = numMatch ? parseInt(numMatch[1], 10) : 14;
    const explicitPad = /補0/.test(text);
    return {
        lengths: [len],
        minLength: null,
        maxLength: null,
        altLengths: [],
        padTarget: len,
        lengthText: `${len}碼`,
        note: explicitPad ? '不足左補0' : ''
    };
}

function importOds(odsPath) {
    const { XLSX } = createWorker();
    const buf = fs.readFileSync(odsPath);
    const wb = XLSX.read(buf, { type: 'buffer' });
    const institutions = [];

    // 1. 銀行 38 家
    const bankRows = XLSX.utils.sheet_to_json(wb.Sheets['銀行38家'], { header: 1, raw: false, defval: '' });
    for (let i = 2; i < bankRows.length; i++) {
        const [, codeRaw, nameRaw, lenRaw, noteRaw] = bankRows[i];
        const code3 = cleanText(codeRaw);
        const name = cleanText(nameRaw);
        if (!/^\d{3}$/.test(code3) || !name) continue;
        const rule = parseBankRule(lenRaw, noteRaw);
        institutions.push({
            category: '銀行',
            code3,
            code7: '',
            name,
            shortName: deriveShortName(code3, name, '銀行'),
            region: '',
            lengths: rule.lengths,
            minLength: rule.minLength,
            maxLength: rule.maxLength,
            altLengths: rule.altLengths,
            padTarget: rule.padTarget,
            lengthText: rule.lengthText,
            note: cleanText(noteRaw)
        });
    }

    // 2. 176 家農漁會（農金資訊）：共用原則置於 groupRules，個別列不再重複長篇備註
    const afiscRows = XLSX.utils.sheet_to_json(wb.Sheets['176家農漁會'], { header: 1, raw: false, defval: '' });
    for (let i = 2; i < afiscRows.length; i++) {
        const [, codeRaw, regionRaw, nameRaw] = afiscRows[i];
        const code3 = cleanText(codeRaw);
        const name = cleanText(nameRaw);
        if (!/^\d{3}$/.test(code3) || !name) continue;
        institutions.push({
            category: '農漁會',
            subGroup: '農金資訊',
            code3,
            code7: '',
            name,
            shortName: deriveShortName(code3, name, '農漁會'),
            region: cleanText(regionRaw),
            lengths: [14],
            minLength: null,
            maxLength: null,
            altLengths: [],
            padTarget: 14,
            lengthText: '14碼',
            note: ''
        });
    }

    // 3. 135 家農漁會（南區資訊中心）：共用原則置於 groupRules
    const southRows = XLSX.utils.sheet_to_json(wb.Sheets['135家農漁會'], { header: 1, raw: false, defval: '' });
    for (let i = 2; i < southRows.length; i++) {
        const [, code3Raw, code7Raw, nameRaw] = southRows[i];
        const code3 = cleanText(code3Raw);
        const code7 = cleanText(code7Raw);
        const name = cleanText(nameRaw);
        if (!/^\d{3}$/.test(code3) || !name) continue;
        institutions.push({
            category: '農漁會',
            subGroup: '南區資訊',
            code3,
            code7,
            name,
            shortName: deriveShortName(code3, name, '農漁會'),
            region: '',
            lengths: [13, 14],
            minLength: null,
            maxLength: null,
            altLengths: [],
            padTarget: 14,
            lengthText: '14碼（13碼左補0）',
            note: ''
        });
    }

    // 4. 23 家信用合作社
    const coopRows = XLSX.utils.sheet_to_json(wb.Sheets['23家信合社'], { header: 1, raw: false, defval: '' });
    let sharedCoopRule = null;
    for (let i = 2; i < coopRows.length; i++) {
        const [, codeRaw, nameRaw, ruleRaw] = coopRows[i];
        const code3 = cleanText(codeRaw);
        const name = cleanText(nameRaw);
        if (!/^\d{3}$/.test(code3) || !name) continue;
        const parsed = parseCreditCoopRule(ruleRaw, sharedCoopRule);
        if (cleanText(ruleRaw) && /13家帳號統一為14碼/.test(cleanText(ruleRaw))) {
            sharedCoopRule = parsed;
        }
        institutions.push({
            category: '信用合作社',
            code3,
            code7: '',
            name,
            shortName: deriveShortName(code3, name, '信用合作社'),
            region: '',
            lengths: parsed.lengths,
            minLength: parsed.minLength,
            maxLength: parsed.maxLength,
            altLengths: parsed.altLengths,
            padTarget: parsed.padTarget,
            lengthText: parsed.lengthText,
            note: parsed.note
        });
    }

    // 建立快速索引：byCode3（處理南區共用 3 碼）與 byCode7
    const byCode3 = {};
    const byCode7 = {};
    const groupedBy3 = new Map();
    for (const inst of institutions) {
        if (!groupedBy3.has(inst.code3)) groupedBy3.set(inst.code3, []);
        groupedBy3.get(inst.code3).push(inst);
        if (inst.code7) {
            byCode7[inst.code7] = {
                code3: inst.code3,
                code7: inst.code7,
                name: inst.name,
                shortName: inst.shortName,
                lengths: inst.lengths,
                minLength: inst.minLength,
                maxLength: inst.maxLength,
                altLengths: inst.altLengths,
                padTarget: inst.padTarget,
                lengthText: inst.lengthText
            };
        }
    }

    for (const [code3, list] of groupedBy3.entries()) {
        if (list.length === 1) {
            const inst = list[0];
            byCode3[code3] = {
                code3,
                name: inst.name,
                shortName: inst.shortName,
                lengths: inst.lengths,
                minLength: inst.minLength,
                maxLength: inst.maxLength,
                altLengths: inst.altLengths,
                padTarget: inst.padTarget,
                lengthText: inst.lengthText,
                shared: false
            };
        } else {
            // 共用 3 碼（皆為南區農漁會），帳號規則一致（13或14碼，不足左補0至14碼）。
            const sample = list[0];
            byCode3[code3] = {
                code3,
                name: `農漁會（代碼 ${code3}，共 ${list.length} 家）`,
                shortName: `農會${code3}`,
                lengths: sample.lengths,
                minLength: sample.minLength,
                maxLength: sample.maxLength,
                altLengths: sample.altLengths,
                padTarget: sample.padTarget,
                lengthText: sample.lengthText,
                shared: true
            };
        }
    }

    // 補上歷史銀行相容名稱（不強制驗證位數）
    for (const [code3, legacy] of Object.entries(LEGACY_BANK_NAMES)) {
        if (!byCode3[code3]) {
            byCode3[code3] = {
                code3,
                name: legacy.name,
                shortName: legacy.shortName,
                lengths: [],
                minLength: null,
                maxLength: null,
                altLengths: [],
                padTarget: null,
                lengthText: '',
                shared: false,
                legacy: true
            };
        }
    }

    // 整理各類別「原則 + 例外」摘要，供查詢介面直接呈現重點而不冗長展開 300 多筆重複規則
    const coopExceptions = institutions
        .filter((x) => x.category === '信用合作社' && !(x.lengths.length === 1 && x.lengths[0] === 14))
        .sort((a, b) => a.code3.localeCompare(b.code3))
        .map((x) => ({ code3: x.code3, name: x.name, shortName: x.shortName, lengthText: x.lengthText, note: x.note }));

    const bankSpecials = institutions
        .filter((x) => x.category === '銀行' && (x.padTarget === null || (x.altLengths && x.altLengths.length > 0)))
        .sort((a, b) => a.code3.localeCompare(b.code3))
        .map((x) => ({ code3: x.code3, name: x.name, lengthText: x.lengthText, note: x.note }));

    const data = {
        totalCount: institutions.length,
        sourceTitle: '各金融機構（銀行、農漁會及信用合作社）實體存款帳戶碼數一覽表',
        groupRules: {
            farmers: {
                title: '農會・漁會（全台 311 家）',
                defaultLength: '統一 14 碼',
                summary: '全部原則為 14 碼，不足時前面補 0（無例外碼數）。',
                tip: '投單請填各農漁會 3 碼代號，勿填 600（600 為農金資訊中心，非金融機構）。'
            },
            coops: {
                title: '信用合作社（全台 23 家）',
                defaultLength: '原則 14 碼',
                summary: '19 家為 14 碼（不足前面補 0），僅以下 4 家為例外：',
                exceptions: coopExceptions
            },
            bankSpecials
        },
        institutions,
        byCode3,
        byCode7
    };

    const compactWorkerPayload = JSON.stringify({
        byCode3: data.byCode3,
        byCode7: data.byCode7
    });

    const jsContent =
        `/* eslint-disable */\n` +
        `// 本檔由 scripts/import-bank-rules.cjs 自動產生，來源為各金融機構實體存款帳戶碼數一覽表（共 ${data.totalCount} 家）。\n` +
        `(function (global) {\n` +
        `    var DATA = ${JSON.stringify(data)};\n` +
        `    global.BANK_RULES_DATA = DATA;\n` +
        `    global.BANK_RULES_WORKER_SOURCE = "self.BANK_RULES_DATA = " + ${JSON.stringify(compactWorkerPayload)} + ";";\n` +
        `})(typeof window !== "undefined" ? window : globalThis);\n`;

    fs.writeFileSync(OUTPUT_PATH, jsContent, 'utf8');
    console.log(`已產出 ${OUTPUT_PATH}`);
    console.log(`總機構數：${institutions.length}（銀行 ${institutions.filter(x => x.category === '銀行').length}、農漁會 ${institutions.filter(x => x.category === '農漁會').length}、信用合作社 ${institutions.filter(x => x.category === '信用合作社').length}）`);
    console.log(`3碼索引：${Object.keys(byCode3).length}、7碼索引：${Object.keys(byCode7).length}`);
}

const inputPath = process.argv[2];
if (!inputPath) {
    console.error('請提供 .ods 檔案路徑，例如：node scripts/import-bank-rules.cjs "C:\\path\\to\\file.ods"');
    process.exit(1);
}
importOds(inputPath);
