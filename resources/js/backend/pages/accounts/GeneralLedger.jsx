import { ArrowDownCircle, ArrowUpCircle, ScrollText, Wallet } from "lucide-react";
import { useMemo, useState } from "react";

import { formatDate, formatMoney, PageHeader, Panel, Select, StatCard } from "./shared";

const accountOptions = [
    { value: "1010", label: "1010 - Bank - Dutch-Bangla Bank" },
    { value: "1020", label: "1020 - Bank - BRAC Bank" },
    { value: "1100", label: "1100 - Accounts Receivable" },
    { value: "2000", label: "2000 - Accounts Payable" },
    { value: "4000", label: "4000 - Online Store Sales Revenue" },
    { value: "5010", label: "5010 - Salaries & Wages" },
];

const ledgerData = {
    "1010": {
        opening: 1520000,
        entries: [
            { date: "2026-06-28", reference: "JE-3998", description: "Order payment - Nusrat Jahan Mim", debit: 21600, credit: 0 },
            { date: "2026-06-30", reference: "JE-4009", description: "Deshi Craft Manufacturing payment", debit: 0, credit: 186400 },
            { date: "2026-07-01", reference: "JE-4017", description: "Refund processed - Nusrat Jahan (Order return)", debit: 0, credit: 12500 },
            { date: "2026-07-02", reference: "JE-4018", description: "Gulf Trade Wholesale supplier payment", debit: 0, credit: 342000 },
            { date: "2026-07-03", reference: "JE-4020", description: "Office rent paid - July", debit: 0, credit: 85000 },
            { date: "2026-07-04", reference: "JE-4021", description: "Order payment - Md. Kamrul Hasan", debit: 48500, credit: 0 },
        ],
    },
    "1020": {
        opening: 1142000,
        entries: [
            { date: "2026-06-29", reference: "JE-4001", description: "Order payment - Ayesha Siddiqua", debit: 42500, credit: 0 },
            { date: "2026-07-03", reference: "JE-4019", description: "Wholesale revenue - Fatema Traders", debit: 216000, credit: 0 },
            { date: "2026-07-04", reference: "JE-4023", description: "Bank service charge", debit: 0, credit: 500 },
        ],
    },
    "1100": {
        opening: 906500,
        entries: [
            { date: "2026-06-30", reference: "JE-4009", description: "Invoice raised - INV-2026-1039", debit: 32400, credit: 0 },
            { date: "2026-07-02", reference: "JE-4015", description: "Invoice raised - INV-2026-1036", debit: 165000, credit: 0 },
            { date: "2026-07-04", reference: "JE-4021", description: "Payment received - INV-2026-1042", debit: 0, credit: 48500 },
        ],
    },
    "2000": {
        opening: 588300,
        entries: [
            { date: "2026-07-01", reference: "JE-4012", description: "Supplier invoice - Dhaka Wholesale Supply", debit: 0, credit: 154200 },
            { date: "2026-07-02", reference: "JE-4018", description: "Payment to Gulf Trade Wholesale", debit: 342000, credit: 0 },
            { date: "2026-07-04", reference: "JE-4024", description: "Supplier invoice - Qatar Airways", debit: 0, credit: 268000 },
        ],
    },
    "4000": {
        opening: 937500,
        entries: [
            { date: "2026-07-01", reference: "JE-4013", description: "Sales revenue recognized - batch", debit: 0, credit: 30000 },
            { date: "2026-07-04", reference: "JE-4021", description: "Order sale - Md. Kamrul Hasan", debit: 0, credit: 18500 },
        ],
    },
    "5010": {
        opening: 0,
        entries: [
            { date: "2026-06-30", reference: "JE-4016", description: "Staff salary accrual - June", debit: 642000, credit: 0 },
        ],
    },
};

export default function GeneralLedger() {
    const [accountId, setAccountId] = useState("1010");

    const account = accountOptions.find((a) => a.value === accountId);
    const ledger = ledgerData[accountId];

    const rowsWithBalance = useMemo(() => {
        let running = ledger.opening;
        return ledger.entries.map((entry) => {
            running = running + entry.debit - entry.credit;
            return { ...entry, balance: running };
        });
    }, [ledger]);

    const totals = useMemo(() => ({
        debit: ledger.entries.reduce((sum, e) => sum + e.debit, 0),
        credit: ledger.entries.reduce((sum, e) => sum + e.credit, 0),
    }), [ledger]);

    const closing = ledger.opening + totals.debit - totals.credit;

    return (
        <div className="min-h-screen ">
            <PageHeader
                icon={ScrollText}
                title="General Ledger"
                subtitle="Running account balances derived from posted journal entries."
                onExport={() => {}}
            />

            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                <StatCard title="Opening Balance" value={formatMoney(ledger.opening)} subtitle={account.label} icon={Wallet} tone="slate" />
                <StatCard title="Total Debit" value={formatMoney(totals.debit)} subtitle="This period" icon={ArrowDownCircle} tone="emerald" />
                <StatCard title="Total Credit" value={formatMoney(totals.credit)} subtitle="This period" icon={ArrowUpCircle} tone="rose" />
                <StatCard title="Closing Balance" value={formatMoney(closing)} subtitle="As of today" icon={ScrollText} tone="sky" />
            </div>

            <Panel
                title="Ledger Entries"
                subtitle="Select an account to view its transaction history"
                toolbar={<Select value={accountId} onChange={setAccountId} options={accountOptions} className="w-72" />}
            >
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500">
                            <tr>
                                <th className="px-4 py-3 font-semibold">Date</th>
                                <th className="px-4 py-3 font-semibold">Reference</th>
                                <th className="px-4 py-3 font-semibold">Description</th>
                                <th className="px-4 py-3 font-semibold">Debit</th>
                                <th className="px-4 py-3 font-semibold">Credit</th>
                                <th className="px-4 py-3 font-semibold">Balance</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            <tr className="bg-slate-50/60">
                                <td className="px-4 py-3 text-slate-400" colSpan={5}>Opening Balance</td>
                                <td className="px-4 py-3 font-semibold text-slate-900">{formatMoney(ledger.opening)}</td>
                            </tr>
                            {rowsWithBalance.map((entry, index) => (
                                <tr key={index} className="hover:bg-slate-50">
                                    <td className="px-4 py-3 text-slate-600">{formatDate(entry.date)}</td>
                                    <td className="px-4 py-3 text-slate-600">{entry.reference}</td>
                                    <td className="px-4 py-3 text-slate-700">{entry.description}</td>
                                    <td className="px-4 py-3 text-emerald-700">{entry.debit ? formatMoney(entry.debit) : "-"}</td>
                                    <td className="px-4 py-3 text-rose-700">{entry.credit ? formatMoney(entry.credit) : "-"}</td>
                                    <td className="px-4 py-3 font-semibold text-slate-900">{formatMoney(entry.balance)}</td>
                                </tr>
                            ))}
                            <tr className="bg-slate-50/60">
                                <td className="px-4 py-3 font-semibold text-slate-700" colSpan={5}>Closing Balance</td>
                                <td className="px-4 py-3 font-bold text-slate-900">{formatMoney(closing)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </Panel>
        </div>
    );
}
