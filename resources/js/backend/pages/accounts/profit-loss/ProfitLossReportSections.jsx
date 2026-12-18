import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatCompactCurrency } from "@backend/utils/currencyFormat";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";

import { Badge, formatDate, formatMoney, Panel, titleCase } from "../shared";

const COLORS = ["#0f766e", "#2563eb", "#7c3aed", "#ea580c", "#e11d48", "#64748b"];

function compactMoney(value, currency) {
    return formatCompactCurrency(value, currency);
}

export function ReportMetric({ label, amount, displayValue, currency, change, tone = "slate", note }) {
    const tones = {
        emerald: "border-emerald-100 bg-emerald-50 text-emerald-800",
        rose: "border-rose-100 bg-rose-50 text-rose-800",
        amber: "border-amber-100 bg-amber-50 text-amber-800",
        sky: "border-sky-100 bg-sky-50 text-sky-800",
        slate: "border-slate-200 bg-white text-slate-900",
    };
    const rising = Number(change) >= 0;

    return (
        <div className={`rounded-xl border p-4 ${tones[tone] || tones.slate}`}>
            <p className="text-sm font-medium opacity-70">{label}</p>
            <p className="mt-2 text-2xl font-bold">{displayValue || formatMoney(amount, currency)}</p>
            <div className="mt-2 min-h-5 text-xs opacity-75">
                {change !== null && change !== undefined ? (
                    <span className="inline-flex items-center gap-1 font-semibold">
                        {rising ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{Math.abs(change)}% vs previous period
                    </span>
                ) : note || "No previous-period comparison"
            }</div>
        </div>
    );
}

export function IncomeStatement({ summary, currency, basis }) {
    const profit = summary.profit.amount;
    const rows = [
        { label: basis === "cash" ? "Customer payments received" : "Issued invoice revenue", value: summary.income.amount, tone: "text-slate-900" },
        { label: "Less: Customer refunds", value: -summary.refunds.amount, tone: "text-rose-600" },
        { label: "Net income", value: summary.net_income, tone: "text-emerald-700", strong: true },
        { label: basis === "cash" ? "Less: Expense payments made" : "Less: Approved expenses", value: -summary.expenses.amount, tone: "text-rose-600" },
    ];

    return (
        <Panel
            title="Income Statement"
            subtitle={basis === "cash"
                ? "Cash Report - actual money received and paid"
                : "Business Performance - income earned and expenses recorded"}
        >
            <div className="divide-y divide-slate-100">
                {rows.map((row) => (
                    <div key={row.label} className={`flex items-center justify-between gap-4 py-3 text-sm ${row.strong ? "bg-slate-50 px-2" : ""}`}>
                        <span className={row.strong ? "font-bold text-slate-900" : "text-slate-600"}>{row.label}</span>
                        <span className={`font-semibold ${row.tone}`}>{formatMoney(row.value, currency)}</span>
                    </div>
                ))}
                <div className={`mt-2 flex items-center justify-between rounded-xl px-4 py-4 ${profit >= 0 ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
                    <div><p className="font-bold">Net {profit >= 0 ? "Profit" : "Loss"}</p><p className="text-xs opacity-75">{summary.margin}% margin</p></div>
                    <p className="text-xl font-bold">{formatMoney(profit, currency)}</p>
                </div>
            </div>
        </Panel>
    );
}

export function InvoiceExpenseSummary({ data, currency }) {
    const groups = [
        { key: "invoices", title: "Invoices", totalLabel: "Invoiced" },
        { key: "expenses", title: "Expenses", totalLabel: "Approved" },
    ];

    return (
        <Panel title="Invoice & Expense Balances" subtitle="Current payment position for records in the selected period">
            <div className="grid gap-4 lg:grid-cols-2">
                {groups.map((group) => {
                    const values = data[group.key];
                    return (
                        <div key={group.key} className="rounded-xl border border-slate-200 p-4">
                            <div className="flex items-center justify-between gap-3">
                                <p className="font-semibold text-slate-800">{group.title}</p>
                                <span className="text-xs font-medium text-slate-400">{values.count} records</span>
                            </div>
                            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                                <div><p className="text-xs text-slate-400">{group.totalLabel}</p><p className="mt-1 font-bold text-slate-900">{formatMoney(values.total, currency)}</p></div>
                                <div><p className="text-xs text-slate-400">Paid</p><p className="mt-1 font-bold text-emerald-700">{formatMoney(values.paid, currency)}</p></div>
                                <div><p className="text-xs text-slate-400">Due</p><p className="mt-1 font-bold text-amber-700">{formatMoney(values.due, currency)}</p></div>
                            </div>
                            <div className="mt-4 flex flex-wrap gap-2 text-xs">
                                <span className="rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">{values.paid_count} paid</span>
                                <span className="rounded-full bg-amber-50 px-2 py-1 font-semibold text-amber-700">{values.partial_count} partial</span>
                                <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-600">{values.unpaid_count} unpaid</span>
                                {values.overdue_count ? <span className="rounded-full bg-rose-50 px-2 py-1 font-semibold text-rose-700">{values.overdue_count} overdue · {formatMoney(values.overdue_amount, currency)}</span> : null}
                            </div>
                        </div>
                    );
                })}
            </div>
            <p className="mt-3 text-xs text-slate-400">Overdue records are also included in partial or unpaid counts.</p>
        </Panel>
    );
}

export function ReportTrend({ data, currency }) {
    return (
        <Panel title="Monthly Performance" subtitle="Income, expenses, refunds, and final profit or loss" className="xl:col-span-2">
            <ResponsiveContainer width="100%" height={310}>
                <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis width={72} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(value) => compactMoney(value, currency)} />
                    <Tooltip formatter={(value) => formatMoney(value, currency)} />
                    <Legend />
                    <Bar dataKey="income" name="Income" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="refunds" name="Refunds" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="profit" name="Profit / Loss" fill="#2563eb" radius={[4, 4, 0, 0]}>
                        {data.map((item) => <Cell key={item.period} fill={item.profit >= 0 ? "#2563eb" : "#be123c"} />)}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </Panel>
    );
}

export function BreakdownList({ title, subtitle, rows, currency, valueKey = "amount" }) {
    const total = rows.reduce((sum, row) => sum + Number(row[valueKey] || 0), 0);
    return (
        <Panel title={title} subtitle={subtitle}>
            <div className="space-y-3">
                {rows.length ? rows.map((row, index) => (
                    <div key={row.module || row.name || row.id}>
                        <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                            <span className="truncate font-medium text-slate-700">{titleCase(row.module || row.name)}</span>
                            <span className="shrink-0 font-bold text-slate-900">{formatMoney(row[valueKey], currency)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${total ? Math.max((row[valueKey] / total) * 100, 3) : 0}%`, backgroundColor: COLORS[index % COLORS.length] }} /></div>
                        {row.count ? <p className="mt-1 text-xs text-slate-400">{row.count} expense records</p> : null}
                    </div>
                )) : <p className="py-10 text-center text-sm text-slate-400">No data for the selected filters.</p>}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm font-bold"><span>Total</span><span>{formatMoney(total, currency)}</span></div>
        </Panel>
    );
}

export function PaymentMethodSummary({ rows, currency, basis }) {
    return (
        <Panel
            title="Payment Method Summary"
            subtitle={basis === "cash" ? "Cash movement by payment method" : "Actual payment activity during this business-performance period"}
        >
            <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-sm">
                    <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                        <tr><th className="pb-2">Method</th><th className="pb-2 text-right">Income</th><th className="pb-2 text-right">Paid</th><th className="pb-2 text-right">Refund</th><th className="pb-2 text-right">Net</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {rows.length ? rows.map((row) => (
                            <tr key={row.method}>
                                <td className="py-3"><p className="font-semibold text-slate-700">{formatPaymentMethod(row.method)}</p><p className="text-xs text-slate-400">{row.count} transactions</p></td>
                                <td className="py-3 text-right font-medium text-emerald-700">{formatMoney(row.income, currency)}</td>
                                <td className="py-3 text-right text-rose-600">{formatMoney(row.expenses, currency)}</td>
                                <td className="py-3 text-right text-amber-600">{formatMoney(row.refunds, currency)}</td>
                                <td className={`py-3 text-right font-bold ${row.net >= 0 ? "text-slate-900" : "text-rose-700"}`}>{formatMoney(row.net, currency)}</td>
                            </tr>
                        )) : <tr><td colSpan={5} className="py-10 text-center text-slate-400">No completed payment activity for this period.</td></tr>}
                    </tbody>
                </table>
            </div>
        </Panel>
    );
}

export function ReportRecords({ rows, currency, basis, onOpen }) {
    return (
        <Panel title="Report Details" subtitle="Latest source records behind the report totals">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[1080px] text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Record</th><th className="px-4 py-3">Party</th><th className="px-4 py-3">Module</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">{basis === "cash" ? "Transaction" : "Paid"}</th><th className="px-4 py-3 text-right">Due</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {rows.length ? rows.map((row, index) => (
                            <tr key={`${row.type}-${row.id}-${index}`} className="hover:bg-slate-50">
                                <td className="px-4 py-3 text-slate-500">{formatDate(row.date)}</td>
                                <td className="px-4 py-3"><button type="button" onClick={() => onOpen(row)} className="font-semibold text-cPrimary600 hover:underline">{row.number}</button></td>
                                <td className="px-4 py-3 text-slate-700">{row.party || "-"}</td>
                                <td className="px-4 py-3 text-slate-500">{titleCase(row.module)}</td>
                                <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${["expense", "expense_payment", "refund"].includes(row.type) ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{titleCase(row.type)}</span></td>
                                <td className="px-4 py-3"><Badge value={row.payment_status} /></td>
                                <td className="px-4 py-3 text-right font-bold text-slate-900">{row.total === null ? "-" : formatMoney(row.total, currency)}</td>
                                <td className="px-4 py-3 text-right font-semibold text-emerald-700">{row.paid === null ? formatMoney(row.amount, currency) : formatMoney(row.paid, currency)}</td>
                                <td className="px-4 py-3 text-right font-semibold text-amber-700">{row.due === null ? "-" : formatMoney(row.due, currency)}</td>
                            </tr>
                        )) : <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-400">No source records found.</td></tr>}
                    </tbody>
                </table>
            </div>
        </Panel>
    );
}
