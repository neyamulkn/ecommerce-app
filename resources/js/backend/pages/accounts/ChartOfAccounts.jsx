import { Banknote, ListTree, Scale, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";

import { Badge, formatMoney, PageHeader, Panel, SearchInput, StatCard } from "./shared";

const accountGroups = [
    {
        type: "Asset",
        normalBalance: "Debit",
        tone: "sky",
        accounts: [
            { code: "1000", name: "Cash in Hand", balance: 184600, status: "active" },
            { code: "1010", name: "Bank - Dutch-Bangla Bank (Current A/C)", balance: 1642000, status: "active" },
            { code: "1020", name: "Bank - BRAC Bank (Current A/C)", balance: 1358000, status: "active" },
            { code: "1100", name: "Accounts Receivable", balance: 864500, status: "active" },
            { code: "1200", name: "Prepaid Expenses", balance: 62000, status: "active" },
            { code: "1300", name: "Office Equipment", balance: 428000, status: "active" },
            { code: "1310", name: "Furniture & Fixtures", balance: 216000, status: "active" },
        ],
    },
    {
        type: "Liability",
        normalBalance: "Credit",
        tone: "rose",
        accounts: [
            { code: "2000", name: "Accounts Payable", balance: 612300, status: "active" },
            { code: "2010", name: "Supplier Payables - Manufacturers", balance: 268000, status: "active" },
            { code: "2020", name: "Supplier Payables - Vendors", balance: 218500, status: "active" },
            { code: "2100", name: "VAT Payable", balance: 96400, status: "active" },
            { code: "2200", name: "Accrued Salaries", balance: 642000, status: "active" },
        ],
    },
    {
        type: "Equity",
        normalBalance: "Credit",
        tone: "slate",
        accounts: [
            { code: "3000", name: "Owner's Capital", balance: 5000000, status: "active" },
            { code: "3100", name: "Retained Earnings", balance: 1846200, status: "active" },
        ],
    },
    {
        type: "Revenue",
        normalBalance: "Credit",
        tone: "emerald",
        accounts: [
            { code: "4000", name: "Online Store Sales Revenue", balance: 986000, status: "active" },
            { code: "4010", name: "Retail Sales Revenue", balance: 642000, status: "active" },
            { code: "4020", name: "Wholesale Revenue", balance: 512000, status: "active" },
            { code: "4030", name: "Shipping Fee Revenue", balance: 198000, status: "active" },
            { code: "4040", name: "Gift Card Revenue", balance: 94000, status: "active" },
        ],
    },
    {
        type: "Expense",
        normalBalance: "Debit",
        tone: "amber",
        accounts: [
            { code: "5000", name: "Office Rent Expense", balance: 85000, status: "active" },
            { code: "5010", name: "Salaries & Wages", balance: 642000, status: "active" },
            { code: "5020", name: "Utilities Expense", balance: 22000, status: "active" },
            { code: "5030", name: "Marketing Expense", balance: 38500, status: "active" },
            { code: "5040", name: "Software & Subscriptions", balance: 15800, status: "active" },
            { code: "5050", name: "Bank Charges", balance: 4200, status: "inactive" },
        ],
    },
];

const typeIcon = { Asset: Banknote, Liability: Scale, Equity: Scale, Revenue: TrendingUp, Expense: TrendingDown };

export default function ChartOfAccounts() {
    const [search, setSearch] = useState("");

    const filteredGroups = useMemo(() => accountGroups
        .map((group) => ({
            ...group,
            accounts: group.accounts.filter((account) =>
                !search
                || account.name.toLowerCase().includes(search.toLowerCase())
                || account.code.includes(search)
            ),
        }))
        .filter((group) => group.accounts.length > 0), [search]);

    const totals = useMemo(() => {
        const byType = Object.fromEntries(accountGroups.map((g) => [g.type, g.accounts.reduce((sum, a) => sum + a.balance, 0)]));
        return byType;
    }, []);

    return (
        <div className="min-h-screen ">
            <PageHeader
                icon={ListTree}
                title="Chart of Accounts"
                subtitle="Full ledger account structure used across journal entries and financial statements."
                onExport={() => {}}
            />

            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
                <StatCard title="Total Assets" value={formatMoney(totals.Asset)} subtitle={`${accountGroups[0].accounts.length} accounts`} icon={Banknote} tone="sky" />
                <StatCard title="Total Liabilities" value={formatMoney(totals.Liability)} subtitle={`${accountGroups[1].accounts.length} accounts`} icon={Scale} tone="rose" />
                <StatCard title="Total Equity" value={formatMoney(totals.Equity)} subtitle={`${accountGroups[2].accounts.length} accounts`} icon={Scale} tone="slate" />
                <StatCard title="Total Revenue" value={formatMoney(totals.Revenue)} subtitle={`${accountGroups[3].accounts.length} accounts`} icon={TrendingUp} tone="emerald" />
                <StatCard title="Total Expenses" value={formatMoney(totals.Expense)} subtitle={`${accountGroups[4].accounts.length} accounts`} icon={TrendingDown} tone="amber" />
            </div>

            <Panel
                title="Accounts"
                subtitle="Grouped by account type"
                toolbar={<SearchInput value={search} onChange={setSearch} placeholder="Search account code or name" />}
            >
                <div className="space-y-6">
                    {filteredGroups.map((group) => {
                        const Icon = typeIcon[group.type];
                        const subtotal = group.accounts.reduce((sum, a) => sum + a.balance, 0);
                        return (
                            <div key={group.type} className="overflow-hidden rounded-lg border border-slate-200">
                                <div className="flex items-center justify-between bg-slate-50 px-4 py-3">
                                    <div className="flex items-center gap-2">
                                        <Icon size={16} className="text-slate-500" />
                                        <span className="text-sm font-bold text-slate-800">{group.type}</span>
                                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">Normal balance: {group.normalBalance}</span>
                                    </div>
                                    <span className="text-sm font-bold text-slate-900">{formatMoney(subtotal)}</span>
                                </div>
                                <table className="w-full min-w-[640px] text-left text-sm">
                                    <thead className="text-slate-500">
                                        <tr>
                                            <th className="px-4 py-2 font-semibold">Code</th>
                                            <th className="px-4 py-2 font-semibold">Account Name</th>
                                            <th className="px-4 py-2 font-semibold">Current Balance</th>
                                            <th className="px-4 py-2 font-semibold">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {group.accounts.map((account) => (
                                            <tr key={account.code} className="hover:bg-slate-50">
                                                <td className="px-4 py-3 font-mono text-xs text-slate-500">{account.code}</td>
                                                <td className="px-4 py-3 font-medium text-slate-800">{account.name}</td>
                                                <td className="px-4 py-3 font-semibold text-slate-900">{formatMoney(account.balance)}</td>
                                                <td className="px-4 py-3"><Badge value={account.status} /></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        );
                    })}
                </div>
            </Panel>
        </div>
    );
}
