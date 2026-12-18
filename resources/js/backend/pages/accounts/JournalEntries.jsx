import { BookOpen, ChevronDown, ChevronRight, FileCheck2, FileEdit, ListChecks } from "lucide-react";
import { Fragment, useMemo, useState } from "react";

import { Badge, FilterChips, formatDate, formatMoney, PageHeader, Panel, SearchInput, StatCard, useFilteredRows } from "./shared";

const statusFilters = [
    { label: "All", value: "" },
    { label: "Posted", value: "posted" },
    { label: "Draft", value: "draft" },
];

const journalEntries = [
    {
        id: "JE-4021", date: "2026-07-04", reference: "INV-2026-1042", description: "Order payment received - Md. Kamrul Hasan", status: "posted", createdBy: "Nusrat Jahan",
        lines: [
            { account: "1010 - Bank - Dutch-Bangla Bank", debit: 48500, credit: 0 },
            { account: "1100 - Accounts Receivable", debit: 0, credit: 48500 },
        ],
    },
    {
        id: "JE-4020", date: "2026-07-03", reference: "EXP-2204", description: "Office rent paid for July", status: "posted", createdBy: "Rakibul Islam",
        lines: [
            { account: "5000 - Office Rent Expense", debit: 85000, credit: 0 },
            { account: "1010 - Bank - Dutch-Bangla Bank", debit: 0, credit: 85000 },
        ],
    },
    {
        id: "JE-4019", date: "2026-07-03", reference: "INV-2026-1041", description: "Wholesale revenue recognized - Fatema Traders", status: "posted", createdBy: "Sabbir Ahmed",
        lines: [
            { account: "1020 - Bank - BRAC Bank", debit: 216000, credit: 0 },
            { account: "4040 - Gift Card Revenue", debit: 0, credit: 216000 },
        ],
    },
    {
        id: "JE-4018", date: "2026-07-02", reference: "SUP-1188", description: "Supplier payment - Gulf Trade Wholesale", status: "posted", createdBy: "Rakibul Islam",
        lines: [
            { account: "2010 - Supplier Payables - Manufacturers", debit: 342000, credit: 0 },
            { account: "1010 - Bank - Dutch-Bangla Bank", debit: 0, credit: 342000 },
        ],
    },
    {
        id: "JE-4017", date: "2026-07-01", reference: "REF-0087", description: "Refund processed - Nusrat Jahan (Order return)", status: "draft", createdBy: "Sabbir Ahmed",
        lines: [
            { account: "4010 - Retail Sales Revenue", debit: 12500, credit: 0 },
            { account: "1010 - Bank - Dutch-Bangla Bank", debit: 0, credit: 12500 },
        ],
    },
    {
        id: "JE-4016", date: "2026-06-30", reference: "PAYROLL-JUN", description: "Staff salary accrual - June", status: "draft", createdBy: "Rakibul Islam",
        lines: [
            { account: "5010 - Salaries & Wages", debit: 642000, credit: 0 },
            { account: "2200 - Accrued Salaries", debit: 0, credit: 642000 },
        ],
    },
];

export default function JournalEntries() {
    const [status, setStatus] = useState("");
    const [search, setSearch] = useState("");
    const [expanded, setExpanded] = useState(() => new Set([journalEntries[0].id]));

    const rows = useFilteredRows(journalEntries, {
        search,
        searchKeys: ["id", "reference", "description"],
        filters: [["status", status]],
    });

    const totals = useMemo(() => ({
        posted: journalEntries.filter((e) => e.status === "posted").length,
        draft: journalEntries.filter((e) => e.status === "draft").length,
        totalDebit: journalEntries.reduce((sum, e) => sum + e.lines.reduce((s, l) => s + l.debit, 0), 0),
    }), []);

    function toggle(id) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }

    return (
        <div className="min-h-screen">
            <PageHeader
                icon={BookOpen}
                title="Journal Entries"
                subtitle="Double-entry bookkeeping records generated from invoices, payments, expenses and payroll."
                onExport={() => {}}
                actions={(
                    <button className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                        + New Entry
                    </button>
                )}
            />

            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                <StatCard title="Total Entries" value={journalEntries.length} subtitle="This period" icon={ListChecks} tone="slate" />
                <StatCard title="Posted" value={totals.posted} subtitle="Reflected in ledger" icon={FileCheck2} tone="emerald" />
                <StatCard title="Draft" value={totals.draft} subtitle="Awaiting posting" icon={FileEdit} tone="amber" />
            </div>

            <Panel
                title="Entry List"
                subtitle="Click a row to view debit / credit lines"
                toolbar={(
                    <>
                        <SearchInput value={search} onChange={setSearch} placeholder="Search entry, reference" />
                        <FilterChips options={statusFilters} value={status} onChange={setStatus} />
                    </>
                )}
            >
                <div className="overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500">
                            <tr>
                                <th className="w-8 px-4 py-3" />
                                <th className="px-4 py-3 font-semibold">Entry No</th>
                                <th className="px-4 py-3 font-semibold">Date</th>
                                <th className="px-4 py-3 font-semibold">Reference</th>
                                <th className="px-4 py-3 font-semibold">Description</th>
                                <th className="px-4 py-3 font-semibold">Amount</th>
                                <th className="px-4 py-3 font-semibold">Status</th>
                                <th className="px-4 py-3 font-semibold">Created By</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.length === 0 ? (
                                <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No journal entries found.</td></tr>
                            ) : rows.map((entry) => {
                                const isOpen = expanded.has(entry.id);
                                const amount = entry.lines.reduce((sum, l) => sum + l.debit, 0);
                                return (
                                    <Fragment key={entry.id}>
                                        <tr className="cursor-pointer hover:bg-slate-50" onClick={() => toggle(entry.id)}>
                                            <td className="px-4 py-4 text-slate-400">{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                                            <td className="px-4 py-4 font-semibold text-slate-900">{entry.id}</td>
                                            <td className="px-4 py-4 text-slate-600">{formatDate(entry.date)}</td>
                                            <td className="px-4 py-4 text-slate-600">{entry.reference}</td>
                                            <td className="px-4 py-4 text-slate-700">{entry.description}</td>
                                            <td className="px-4 py-4 font-semibold text-slate-900">{formatMoney(amount)}</td>
                                            <td className="px-4 py-4"><Badge value={entry.status} /></td>
                                            <td className="px-4 py-4 text-slate-600">{entry.createdBy}</td>
                                        </tr>
                                        {isOpen ? (
                                            <tr>
                                                <td colSpan={8} className="bg-slate-50 px-4 py-3">
                                                    <table className="w-full text-left text-xs">
                                                        <thead className="text-slate-400">
                                                            <tr>
                                                                <th className="px-3 py-1.5 font-semibold">Account</th>
                                                                <th className="px-3 py-1.5 font-semibold">Debit</th>
                                                                <th className="px-3 py-1.5 font-semibold">Credit</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-200">
                                                            {entry.lines.map((line, index) => (
                                                                <tr key={index}>
                                                                    <td className="px-3 py-2 text-slate-700">{line.account}</td>
                                                                    <td className="px-3 py-2 text-emerald-700">{line.debit ? formatMoney(line.debit) : "-"}</td>
                                                                    <td className="px-3 py-2 text-rose-700">{line.credit ? formatMoney(line.credit) : "-"}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </td>
                                            </tr>
                                        ) : null}
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <div className="mt-3 text-xs text-slate-400">Showing {rows.length} of {journalEntries.length} journal entries</div>
            </Panel>
        </div>
    );
}
