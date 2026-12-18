import { formatPaymentMethod } from "@backend/utils/paymentMethod";

import { formatDate, formatMoney, titleCase } from "../shared";

function PrintTable({ headers, rows, alignRightFrom = Number.POSITIVE_INFINITY }) {
    return (
        <table className="profit-loss-print-table">
            <thead>
                <tr>
                    {headers.map((header, index) => (
                        <th key={header} className={index >= alignRightFrom ? "text-right" : ""}>{header}</th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.length ? rows.map((row, rowIndex) => (
                    <tr key={`${row[0]}-${rowIndex}`}>
                        {row.map((value, index) => (
                            <td key={`${index}-${value}`} className={index >= alignRightFrom ? "text-right" : ""}>{value}</td>
                        ))}
                    </tr>
                )) : (
                    <tr><td colSpan={headers.length} className="text-center">No data available.</td></tr>
                )}
            </tbody>
        </table>
    );
}

export default function ProfitLossPrint({ report }) {
    if (!report) return null;

    const { filters, summary, invoice_expense_summary: balances } = report;
    const basisLabel = filters.basis === "cash" ? "Cash Report" : "Business Performance";
    const moduleLabel = report.modules.find((item) => item.value === filters.module_key)?.label || "All Business Modules";
    const paidHeading = filters.basis === "cash" ? "Transaction" : "Paid";
    const profitLabel = summary.profit.amount >= 0 ? "Net Profit" : "Net Loss";

    const statementRows = [
        [filters.basis === "cash" ? "Customer payments received" : "Issued invoice revenue", formatMoney(summary.income.amount, filters.currency)],
        ["Less: Customer refunds", formatMoney(-summary.refunds.amount, filters.currency)],
        ["Net income", formatMoney(summary.net_income, filters.currency)],
        [filters.basis === "cash" ? "Less: Expense payments made" : "Less: Approved expenses", formatMoney(-summary.expenses.amount, filters.currency)],
        [profitLabel, formatMoney(summary.profit.amount, filters.currency)],
        ["Profit margin", `${summary.margin}%`],
    ];
    const balanceRows = [
        ["Invoices", balances.invoices.count, formatMoney(balances.invoices.total, filters.currency), formatMoney(balances.invoices.paid, filters.currency), formatMoney(balances.invoices.due, filters.currency), balances.invoices.paid_count, balances.invoices.partial_count, balances.invoices.unpaid_count, balances.invoices.overdue_count],
        ["Expenses", balances.expenses.count, formatMoney(balances.expenses.total, filters.currency), formatMoney(balances.expenses.paid, filters.currency), formatMoney(balances.expenses.due, filters.currency), balances.expenses.paid_count, balances.expenses.partial_count, balances.expenses.unpaid_count, balances.expenses.overdue_count],
    ];
    const recordRows = report.records.map((row) => [
        formatDate(row.date),
        row.number,
        row.party || "-",
        titleCase(row.module),
        titleCase(row.type),
        titleCase(row.payment_status),
        row.total === null ? "-" : formatMoney(row.total, filters.currency),
        row.paid === null ? formatMoney(row.amount, filters.currency) : formatMoney(row.paid, filters.currency),
        row.due === null ? "-" : formatMoney(row.due, filters.currency),
    ]);

    return (
        <>
            <style>{PRINT_STYLES}</style>
            <div id="profit-loss-print-area" className="hidden">
                <article>
                    <header className="profit-loss-print-header">
                        <div>
                            <p className="profit-loss-print-kicker">Financial Report</p>
                            <h1>Profit &amp; Loss Report</h1>
                            <p>{basisLabel} · {moduleLabel}</p>
                        </div>
                        <div className="profit-loss-print-meta">
                            <p><strong>Period:</strong> {formatDate(filters.date_from)} – {formatDate(filters.date_to)}</p>
                            <p><strong>Currency:</strong> {filters.currency}</p>
                            <p><strong>Generated:</strong> {formatDate(report.generated_at)}</p>
                        </div>
                    </header>

                    <section className="profit-loss-print-section profit-loss-print-keep">
                        <h2>Income Statement</h2>
                        <PrintTable headers={["Description", "Amount"]} rows={statementRows} alignRightFrom={1} />
                    </section>

                    <section className="profit-loss-print-section profit-loss-print-keep">
                        <h2>Invoice &amp; Expense Balances</h2>
                        <PrintTable
                            headers={["Type", "Records", "Total", "Paid", "Due", "Paid #", "Partial #", "Unpaid #", "Overdue #"]}
                            rows={balanceRows}
                            alignRightFrom={1}
                        />
                    </section>

                    <div className="profit-loss-print-columns">
                        <section className="profit-loss-print-section profit-loss-print-keep">
                            <h2>Top Income Sources</h2>
                            <PrintTable
                                headers={["Source", "Amount"]}
                                rows={report.income_sources.map((row) => [titleCase(row.name), formatMoney(row.amount, filters.currency)])}
                                alignRightFrom={1}
                            />
                        </section>
                        <section className="profit-loss-print-section profit-loss-print-keep">
                            <h2>Top Expense Categories</h2>
                            <PrintTable
                                headers={["Category", "Records", "Amount"]}
                                rows={report.expense_categories.map((row) => [row.name, row.count, formatMoney(row.amount, filters.currency)])}
                                alignRightFrom={1}
                            />
                        </section>
                    </div>

                    <section className="profit-loss-print-section profit-loss-print-keep">
                        <h2>Payment Method Summary</h2>
                        <PrintTable
                            headers={["Method", "Transactions", "Income", "Expenses Paid", "Refunds", "Net"]}
                            rows={report.payment_methods.map((row) => [formatPaymentMethod(row.method), row.count, formatMoney(row.income, filters.currency), formatMoney(row.expenses, filters.currency), formatMoney(row.refunds, filters.currency), formatMoney(row.net, filters.currency)])}
                            alignRightFrom={1}
                        />
                    </section>

                    <section className="profit-loss-print-section">
                        <h2>Report Details</h2>
                        <PrintTable
                            headers={["Date", "Record", "Party", "Module", "Type", "Payment", "Total", paidHeading, "Due"]}
                            rows={recordRows}
                            alignRightFrom={6}
                        />
                    </section>
                </article>
            </div>
        </>
    );
}

const PRINT_STYLES = `
@media print {
    @page {
        size: A4 landscape;
        margin: 10mm;
    }

    html,
    body {
        background: #ffffff !important;
    }

    body.profit-loss-print-mode > *:not(#profit-loss-print-portal) {
        display: none !important;
    }

    body.profit-loss-print-mode #profit-loss-print-portal,
    body.profit-loss-print-mode #profit-loss-print-area {
        display: block !important;
    }

    body.profit-loss-print-mode #profit-loss-print-area,
    body.profit-loss-print-mode #profit-loss-print-area > article {
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        padding: 0 !important;
        color: #0f172a !important;
        font-family: Arial, sans-serif !important;
        font-size: 9pt !important;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
    }

    .profit-loss-print-header {
        display: flex;
        justify-content: space-between;
        gap: 24px;
        border-bottom: 2px solid #0f172a;
        padding-bottom: 12px;
        margin-bottom: 16px;
    }

    .profit-loss-print-header h1 {
        margin: 2px 0 4px;
        font-size: 22pt;
        line-height: 1.1;
    }

    .profit-loss-print-header p,
    .profit-loss-print-meta p {
        margin: 2px 0;
    }

    .profit-loss-print-kicker {
        color: #64748b;
        font-size: 8pt;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }

    .profit-loss-print-meta {
        min-width: 260px;
        text-align: right;
    }

    .profit-loss-print-section {
        margin-bottom: 16px;
    }

    .profit-loss-print-section h2 {
        margin: 0 0 6px;
        font-size: 12pt;
    }

    .profit-loss-print-columns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;
    }

    .profit-loss-print-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: auto;
    }

    .profit-loss-print-table th,
    .profit-loss-print-table td {
        border: 1px solid #cbd5e1;
        padding: 5px 6px;
        vertical-align: top;
    }

    .profit-loss-print-table th {
        background: #e2e8f0 !important;
        font-size: 8pt;
        text-align: left;
    }

    .profit-loss-print-table tr,
    .profit-loss-print-keep {
        break-inside: avoid;
        page-break-inside: avoid;
    }

    .profit-loss-print-table thead {
        display: table-header-group;
    }

    .profit-loss-print-table .text-right {
        text-align: right;
        white-space: nowrap;
    }

    .profit-loss-print-table .text-center {
        text-align: center;
    }
}
`;
