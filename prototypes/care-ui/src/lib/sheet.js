// Read a spreadsheet the shop already has — .xlsx (Excel 2007+) or .csv — into rows of text cells, in the browser,
// with no library: .xlsx is a zip of XML files, unzipped with the built-in DecompressionStream. Old .xls (binary)
// is not read — the shop is asked to "Save As .xlsx / CSV" (the real backend reads all three with PhpSpreadsheet).
// Also: downloadCsv() for templates (UTF-8 BOM so Excel shows Bangla correctly).

/** file → Promise<string[][]> (first sheet, empty trailing rows dropped). Throws Error with a Bangla message. */
export async function readSheet(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.xls')) throw new Error('পুরোনো .xls ফাইল পড়া যায় না — Excel-এ "Save As" দিয়ে .xlsx বা CSV করে দিন');
    const buf = new Uint8Array(await file.arrayBuffer());
    const isZip = buf[0] === 0x50 && buf[1] === 0x4b; // "PK"
    const rows = isZip ? await readXlsx(buf) : parseCsv(decodeText(buf));
    while (rows.length && rows[rows.length - 1].every((c) => !String(c).trim())) rows.pop();
    if (!rows.length) throw new Error('ফাইলে কোনো সারি পাওয়া যায়নি');
    return rows;
}

function decodeText(buf) {
    const utf8 = new TextDecoder('utf-8').decode(buf);
    return utf8.replace(/^﻿/, '');
}

/** CSV / TSV / semicolon — quotes and new lines inside quotes handled. */
export function parseCsv(text) {
    const first = text.split(/\r?\n/, 1)[0] || '';
    const sep = [',', ';', '\t'].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [];
    let row = [];
    let cell = '';
    let q = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (q) {
            if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
            else if (ch === '"') q = false;
            else cell += ch;
        } else if (ch === '"') q = true;
        else if (ch === sep) row.push(cell), (cell = '');
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(cell), rows.push(row), (row = []), (cell = '');
        } else cell += ch;
    }
    if (cell || row.length) row.push(cell), rows.push(row);
    return rows.map((r) => r.map((c) => c.trim()));
}

/* ---------- .xlsx ---------- */

async function unzip(buf) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('ফাইলটা খোলা গেল না — ঠিক Excel ফাইল কি না দেখুন');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {};
    for (let n = 0; n < count; n++) {
        const method = dv.getUint16(p + 10, true);
        const size = dv.getUint32(p + 20, true);
        const nameLen = dv.getUint16(p + 28, true);
        const extra = dv.getUint16(p + 30, true);
        const comment = dv.getUint16(p + 32, true);
        const local = dv.getUint32(p + 42, true);
        const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
        files[name] = { method, size, local };
        p += 46 + nameLen + extra + comment;
    }
    const read = async (name) => {
        const f = files[name];
        if (!f) return null;
        const start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
        const raw = buf.subarray(start, start + f.size);
        if (f.method === 0) return new TextDecoder().decode(raw);
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Response(stream).text();
    };
    return { files, read };
}

async function readXlsx(buf) {
    const zip = await unzip(buf);
    const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
    const shared = [];
    const ss = await zip.read('xl/sharedStrings.xml');
    if (ss) for (const si of xml(ss).getElementsByTagName('si')) shared.push([...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
    // first sheet in workbook order (falls back to sheet1.xml)
    let sheetPath = 'xl/worksheets/sheet1.xml';
    const wb = await zip.read('xl/workbook.xml');
    const rels = await zip.read('xl/_rels/workbook.xml.rels');
    if (wb && rels) {
        const first = xml(wb).getElementsByTagName('sheet')[0];
        const rid = first?.getAttribute('r:id') || first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        const rel = [...xml(rels).getElementsByTagName('Relationship')].find((r) => r.getAttribute('Id') === rid);
        const target = rel?.getAttribute('Target');
        if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    }
    const sheet = await zip.read(sheetPath);
    if (!sheet) throw new Error('ফাইলে কোনো শিট পাওয়া যায়নি');
    const rows = [];
    for (const r of xml(sheet).getElementsByTagName('row')) {
        const idx = Number(r.getAttribute('r')) - 1;
        const out = [];
        for (const c of r.getElementsByTagName('c')) {
            const ref = c.getAttribute('r') || '';
            const col = colIndex(ref.replace(/\d+/g, '')) ?? out.length;
            const t = c.getAttribute('t');
            const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
            let val = v;
            if (t === 's') val = shared[Number(v)] ?? '';
            else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
            else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
            out[col] = String(val).trim();
        }
        rows[idx >= 0 ? idx : rows.length] = Array.from(out, (x) => x ?? '');
    }
    return Array.from(rows, (x) => x || []);
}

function colIndex(letters) {
    if (!letters) return null;
    let n = 0;
    for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
}

/* ---------- download ---------- */

/** rows: string[][] → saves a .csv the shop opens in Excel (BOM keeps Bangla readable). */
export function downloadCsv(filename, rows) {
    const esc = (v) => {
        const s = String(v ?? '');
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const text = '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
