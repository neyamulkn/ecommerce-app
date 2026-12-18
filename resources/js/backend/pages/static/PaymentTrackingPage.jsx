import {
    AlertTriangle,
    Banknote,
    CalendarDays,
    CheckCircle2,
    CreditCard,
    Download,
    Filter,
    Plus,
    ReceiptText,
    Search,
    Wallet,
} from "lucide-react";

const payments = [
    {
        receipt: "RCPT-2026-001",
        invoice: "INV-2026-001",
        customer: "Hasan Ali",
        module: "Electronics",
        amount: "৳ 1,00,000",
        method: "Bank Transfer",
        status: "Paid",
        date: "22 Jun 2026",
        collectedBy: "Admin",
    },
    {
        receipt: "RCPT-2026-002",
        invoice: "INV-2026-002",
        customer: "Karim Traders",
        module: "Fashion",
        amount: "৳ 75,000",
        method: "Cash",
        status: "Partial",
        date: "21 Jun 2026",
        collectedBy: "Nadia",
    },
    {
        receipt: "RCPT-2026-003",
        invoice: "INV-2026-003",
        customer: "Rahim Uddin",
        module: "Home & Living",
        amount: "৳ 45,000",
        method: "Card",
        status: "Due",
        date: "20 Jun 2026",
        collectedBy: "Sales Team",
    },
];

const invoices = [
    {
        invoice: "INV-2026-001",
        customer: "Hasan Ali",
        total: "৳ 1,65,000",
        paid: "৳ 1,65,000",
        due: "৳ 0",
        status: "Paid",
        dueDate: "30 Jun 2026",
    },
    {
        invoice: "INV-2026-002",
        customer: "Karim Traders",
        total: "৳ 2,40,000",
        paid: "৳ 75,000",
        due: "৳ 1,65,000",
        status: "Partial",
        dueDate: "25 Jun 2026",
    },
    {
        invoice: "INV-2026-003",
        customer: "Rahim Uddin",
        total: "৳ 80,000",
        paid: "৳ 0",
        due: "৳ 80,000",
        status: "Overdue",
        dueDate: "18 Jun 2026",
    },
];

const stats = [
    { title: "Total Received", value: "৳ 42.8L", icon: Wallet },
    { title: "Total Due", value: "৳ 9.6L", icon: AlertTriangle },
    { title: "Paid Invoices", value: "186", icon: CheckCircle2 },
    { title: "Partial Payments", value: "42", icon: ReceiptText },
];

function StatusBadge({ value }) {
    const colors = {
        Paid: "bg-emerald-50 text-emerald-700",
        Partial: "bg-amber-50 text-amber-700",
        Due: "bg-blue-50 text-blue-700",
        Overdue: "bg-rose-50 text-rose-700",
    };

    return (
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${colors[value] || "bg-slate-100 text-slate-700"}`}>
            {value}
        </span>
    );
}

export default function PaymentTrackingPage() {
    return (
        <div className="min-h-screen ">
            <div className="mb-6 flex items-start justify-between">
                <div>
                    <p className="text-sm font-semibold text-indigo-600">Sales & Finance</p>
                    <h1 className="text-2xl font-bold text-slate-900">Payment Tracking</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Track invoice payments, partial payments, due and receipts.
                    </p>
                </div>

                <button className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
                    <Plus size={16} />
                    Record Payment
                </button>
            </div>

            <div className="mb-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
                {stats.map((item) => {
                    const Icon = item.icon;

                    return (
                        <div key={item.title} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                                <Icon size={24} />
                            </div>
                            <p className="text-sm text-slate-500">{item.title}</p>
                            <h3 className="mt-1 text-2xl font-bold text-slate-900">{item.value}</h3>
                        </div>
                    );
                })}
            </div>

            <div className="mb-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
                <div className="xl:col-span-2 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-5 flex items-center justify-between">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900">Recent Payments</h2>
                            <p className="text-sm text-slate-500">Latest customer payment receipts.</p>
                        </div>

                        <div className="flex gap-2">
                            <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                                <Filter size={16} />
                                Filter
                            </button>

                            <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                                <Download size={16} />
                                Export
                            </button>
                        </div>
                    </div>

                    <div className="mb-4 relative">
                        <Search className="absolute left-3 top-3 text-slate-400" size={18} />
                        <input
                            placeholder="Search receipt, invoice, customer..."
                            className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
                        />
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-200">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Receipt</th>
                                    <th className="px-4 py-3">Customer</th>
                                    <th className="px-4 py-3">Invoice</th>
                                    <th className="px-4 py-3">Amount</th>
                                    <th className="px-4 py-3">Method</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Date</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-slate-100">
                                {payments.map((payment) => (
                                    <tr key={payment.receipt}>
                                        <td className="px-4 py-4 font-semibold text-slate-900">{payment.receipt}</td>
                                        <td className="px-4 py-4">
                                            <p className="font-medium text-slate-800">{payment.customer}</p>
                                            <p className="text-xs text-slate-500">{payment.module}</p>
                                        </td>
                                        <td className="px-4 py-4 text-slate-600">{payment.invoice}</td>
                                        <td className="px-4 py-4 font-semibold text-slate-900">{payment.amount}</td>
                                        <td className="px-4 py-4 text-slate-600">{payment.method}</td>
                                        <td className="px-4 py-4"><StatusBadge value={payment.status} /></td>
                                        <td className="px-4 py-4 text-slate-600">{payment.date}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="mb-1 text-lg font-bold text-slate-900">Payment Methods</h2>
                    <p className="mb-5 text-sm text-slate-500">Collection summary by method.</p>

                    <div className="space-y-4">
                        <MethodCard icon={Banknote} title="Cash" amount="৳ 12.4L" count="86 payments" />
                        <MethodCard icon={CreditCard} title="Card" amount="৳ 8.1L" count="42 payments" />
                        <MethodCard icon={Wallet} title="Mobile Wallet" amount="৳ 10.7L" count="64 payments" />
                        <MethodCard icon={ReceiptText} title="Bank Transfer" amount="৳ 11.6L" count="35 payments" />
                    </div>
                </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-5">
                    <h2 className="text-lg font-bold text-slate-900">Invoice Payment Status</h2>
                    <p className="text-sm text-slate-500">Track paid, partial, due and overdue invoices.</p>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500">
                            <tr>
                                <th className="px-4 py-3">Invoice</th>
                                <th className="px-4 py-3">Customer</th>
                                <th className="px-4 py-3">Total</th>
                                <th className="px-4 py-3">Paid</th>
                                <th className="px-4 py-3">Due</th>
                                <th className="px-4 py-3">Due Date</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3">Action</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                            {invoices.map((invoice) => (
                                <tr key={invoice.invoice}>
                                    <td className="px-4 py-4 font-semibold text-slate-900">{invoice.invoice}</td>
                                    <td className="px-4 py-4 text-slate-600">{invoice.customer}</td>
                                    <td className="px-4 py-4 font-semibold text-slate-900">{invoice.total}</td>
                                    <td className="px-4 py-4 text-emerald-600 font-semibold">{invoice.paid}</td>
                                    <td className="px-4 py-4 text-rose-600 font-semibold">{invoice.due}</td>
                                    <td className="px-4 py-4 text-slate-600">{invoice.dueDate}</td>
                                    <td className="px-4 py-4"><StatusBadge value={invoice.status} /></td>
                                    <td className="px-4 py-4">
                                        <button className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
                                            Record
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

function MethodCard({ icon: Icon, title, amount, count }) {
    return (
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 p-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Icon size={22} />
            </div>

            <div>
                <h3 className="font-semibold text-slate-900">{title}</h3>
                <p className="text-sm text-slate-500">{count}</p>
            </div>

            <div className="ml-auto font-bold text-slate-900">{amount}</div>
        </div>
    );
}
