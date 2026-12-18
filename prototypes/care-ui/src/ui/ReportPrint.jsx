// Print any report — copied from core's ProfitLossReport (resources/js/backend/pages/accounts/ProfitLossReport.jsx):
// a clean copy goes into a body-level portal, the body gets a print-mode class, window.print(), and everything is
// removed again on "afterprint" (or after 60 s). The copy carries a header — shop, report name, period (the filter the
// user chose: day / month / custom), printed at — so a printed sheet can be filed as a record (owner 2026-11-24).
//
//   printReport({ title, period, node, shop })   node = the on-screen report element (buttons / inputs are dropped)
//   <PrintButton title="…" period="…" target={ref} />   one button for every report page

import { Printer } from 'lucide-react';
import { Button } from './kit';
import { fmtNum, lx } from '../lib/format';

const CLASS = 'nk-report-print-mode';
const PORTAL = 'nk-report-print-portal';

const STYLES = `
@media print {
    @page { size: A4; margin: 10mm; }
    html, body { background: #fff !important; }
    body.${CLASS} > *:not(#${PORTAL}) { display: none !important; }
    body.${CLASS} #${PORTAL} { display: block !important; }
    #${PORTAL}, #${PORTAL} * {
        color: #0f172a !important; background: transparent !important; box-shadow: none !important;
        print-color-adjust: exact; -webkit-print-color-adjust: exact;
    }
    #${PORTAL} { font-family: 'Hind Siliguri', 'Noto Sans Bengali', Arial, sans-serif; font-size: 10pt; }
    #${PORTAL} button, #${PORTAL} input, #${PORTAL} select, #${PORTAL} textarea, #${PORTAL} [role="switch"],
    #${PORTAL} .nk-no-print, #${PORTAL} nav { display: none !important; }
    #${PORTAL} .nk-print-head { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
    #${PORTAL} .nk-print-head h1 { margin: 0 0 2px; font-size: 16pt; font-weight: 700; }
    #${PORTAL} .nk-print-head p { margin: 0; font-size: 9pt; }
    #${PORTAL} .nk-print-meta { text-align: right; }
    #${PORTAL} table { width: 100%; border-collapse: collapse; }
    #${PORTAL} th, #${PORTAL} td { border: 1px solid #cbd5e1 !important; padding: 4px 6px; vertical-align: top; }
    #${PORTAL} th { background: #f1f5f9 !important; font-weight: 600; }
    #${PORTAL} tr, #${PORTAL} li, #${PORTAL} section { break-inside: avoid; }
    #${PORTAL} [class*="rounded"] { border-color: #e2e8f0 !important; }
    #${PORTAL} .nk-print-foot { margin-top: 10px; border-top: 1px solid #cbd5e1; padding-top: 4px; font-size: 8pt; }
}
#${PORTAL} { display: none; }
`;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const now = () => new Date().toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' });

const monthStart = (k) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + k);
    return d;
};
/** "YYYY-MM" of this month (k=0), last month (k=-1) … — for "এই মাস / গত মাস" filters on list pages. */
export const ymOf = (k = 0) => {
    const d = monthStart(k);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
/** The month's name for the print header: "নভেম্বর ২০২৬". */
export const monthName = (k = 0) => monthStart(k).toLocaleDateString(lx('bn-BD', 'en-GB'), { month: 'long', year: 'numeric' });

function ensureStyles() {
    if (document.getElementById('nk-report-print-styles')) return;
    const st = document.createElement('style');
    st.id = 'nk-report-print-styles';
    st.textContent = STYLES;
    document.head.appendChild(st);
}

/** Print one report area with a record header. Returns false when there is nothing to print. */
export function printReport({ title, period, node, shop = '' }) {
    if (!node) return false;
    ensureStyles();
    const previousTitle = document.title;
    const portal = document.createElement('div');
    portal.id = PORTAL;
    portal.innerHTML = `<header class="nk-print-head"><div><h1>${esc(title)}</h1><p>${esc(shop)}</p></div><div class="nk-print-meta"><p><b>${lx('সময়কাল', 'Period')}:</b> ${esc(period || '—')}</p><p><b>${lx('প্রিন্ট', 'Printed')}:</b> ${esc(now())}</p></div></header>`;
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[data-print-hide], .nk-no-print').forEach((el) => el.remove());
    portal.appendChild(copy);
    const foot = document.createElement('p');
    foot.className = 'nk-print-foot';
    foot.textContent = `${shop ? `${shop} · ` : ''}${lx('NKPharmix থেকে প্রিন্ট — রেকর্ড হিসেবে রাখুন', 'Printed from NKPharmix — keep for your records')}`;
    portal.appendChild(foot);
    document.body.appendChild(portal);
    document.title = `${title}${period ? ` — ${period}` : ''}`;
    document.body.classList.add(CLASS);

    let timer;
    const cleanup = () => {
        window.clearTimeout(timer);
        document.body.classList.remove(CLASS);
        document.title = previousTitle;
        portal.remove();
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    try {
        window.print();
    } catch (e) {
        cleanup();
        throw e;
    }
    timer = window.setTimeout(cleanup, 60000);
    return true;
}

/**
 * A list page (বিক্রির খাতা, কেনার খাতা, স্টকের ইতিহাস): print EVERY row that matches the filters — not only the page
 * on screen — as a plain table, with the same record header. Same shape as the CSV (headers + rows), plus total lines.
 *   printTable({ title, period, headers: [...], rows: [[...]], totals: [[label, value]], shop, rightFrom })
 */
export function printTable({ title, period, headers = [], rows = [], totals = [], shop = '', rightFrom = Infinity }) {
    const node = document.createElement('div');
    const cell = (v, i, tag) => `<${tag}${i >= rightFrom ? ' style="text-align:right"' : ''}>${esc(v)}</${tag}>`;
    node.innerHTML =
        `<p style="margin:0 0 6px;font-size:9pt">${lx(`মোট ${esc(fmtNum(rows.length))}টা সারি`, `${esc(fmtNum(rows.length))} rows in all`)}</p>` +
        `<table><thead><tr>${headers.map((h, i) => cell(h, i, 'th')).join('')}</tr></thead><tbody>${
            rows.length ? rows.map((r) => `<tr>${r.map((v, i) => cell(v, i, 'td')).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}">${lx('কিছু নেই', 'Nothing here')}</td></tr>`
        }</tbody></table>` +
        (totals.length ? `<table style="margin-top:8px;width:auto;margin-left:auto">${totals.map(([k, v]) => `<tr><th>${esc(k)}</th><td style="text-align:right">${esc(v)}</td></tr>`).join('')}</table>` : '');
    return printReport({ title, period, node, shop });
}

/** The one print button for report pages. `target` = a ref to the report area (what is on screen, with its filters). */
export function PrintButton({ title, period, target, shop, label = lx('প্রিন্ট', 'Print'), className }) {
    return (
        <Button variant="outline" className={className} onClick={() => printReport({ title, period, node: target?.current, shop })}>
            <Printer className="h-4 w-4" /> {label}
        </Button>
    );
}
