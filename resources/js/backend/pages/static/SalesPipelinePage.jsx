import {
    ArrowRight,
    BriefcaseBusiness,
    CircleDollarSign,
    Clock,
    Plus,
    TrendingUp,
    User,
} from "lucide-react";

const columns = [
    {
        title: "New Lead",
        value: "৳ 18,40,000",
        count: 8,
        color: "bg-blue-50 text-blue-700",
        deals: [
            { name: "Smartphone Bulk Order", customer: "Aminul Islam", amount: "৳ 3,20,000", module: "Fashion" },
            { name: "Kitchenware Wholesale", customer: "Rahman Group", amount: "৳ 2,10,000", module: "Home & Living" },
        ],
    },
    {
        title: "Contacted",
        value: "৳ 22,50,000",
        count: 12,
        color: "bg-cyan-50 text-cyan-700",
        deals: [
            { name: "Corporate Gift Hampers", customer: "ABC Ltd", amount: "৳ 7,50,000", module: "Fashion" },
            { name: "School Uniform Order", customer: "Nusrat Jahan", amount: "৳ 1,40,000", module: "Home & Living" },
        ],
    },
    {
        title: "Quotation Sent",
        value: "৳ 31,80,000",
        count: 15,
        color: "bg-amber-50 text-amber-700",
        deals: [
            { name: "Premium Electronics Bundle", customer: "Hasan Ali", amount: "৳ 12,50,000", module: "Electronics" },
            { name: "Retail Store Restock", customer: "Karim Traders", amount: "৳ 8,40,000", module: "Fashion" },
        ],
    },
    {
        title: "Negotiation",
        value: "৳ 16,90,000",
        count: 6,
        color: "bg-purple-50 text-purple-700",
        deals: [
            { name: "Wholesale Grocery Contract", customer: "Makkah Traders", amount: "৳ 14,00,000", module: "Wholesale" },
            { name: "Corporate Uniform Order", customer: "BD Textile", amount: "৳ 2,90,000", module: "Corporate Gifts" },
        ],
    },
    {
        title: "Won",
        value: "৳ 9,80,000",
        count: 4,
        color: "bg-emerald-50 text-emerald-700",
        deals: [
            { name: "Eid Fashion Collection", customer: "Fatema Begum", amount: "৳ 4,80,000", module: "Electronics" },
            { name: "Office Supplies Contract", customer: "Rafiq Group", amount: "৳ 5,00,000", module: "Bulk Order" },
        ],
    },
];

const stats = [
    { title: "Total Pipeline", value: "৳ 99.4L", icon: CircleDollarSign },
    { title: "Open Deals", value: "41", icon: BriefcaseBusiness },
    { title: "Win Rate", value: "38%", icon: TrendingUp },
    { title: "Avg Close Time", value: "12 Days", icon: Clock },
];

export default function SalesPipelinePage() {
    return (
        <div className="min-h-screen">
            <div className="mb-6 flex items-start justify-between">
                <div>
                    <p className="text-sm font-semibold text-indigo-600">CRM Sales</p>
                    <h1 className="text-2xl font-bold text-slate-900">Sales Pipeline</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Visual kanban pipeline from lead to won deal.
                    </p>
                </div>

                <button className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
                    <Plus size={16} />
                    Add Deal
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

            <div className="overflow-x-auto pb-3">
                <div className="flex min-w-[1200px] gap-5">
                    {columns.map((column) => (
                        <div key={column.title} className="w-[280px] shrink-0">
                            <div className="mb-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className="mb-2 flex items-center justify-between">
                                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${column.color}`}>
                                        {column.title}
                                    </span>

                                    <span className="text-sm font-semibold text-slate-500">
                                        {column.count}
                                    </span>
                                </div>

                                <h3 className="text-xl font-bold text-slate-900">{column.value}</h3>
                            </div>

                            <div className="space-y-4">
                                {column.deals.map((deal) => (
                                    <div key={deal.name} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                                        <div className="mb-3 flex items-start justify-between">
                                            <div>
                                                <h4 className="font-semibold text-slate-900">{deal.name}</h4>
                                                <p className="mt-1 text-sm text-slate-500">{deal.module}</p>
                                            </div>

                                            <ArrowRight size={17} className="text-slate-400" />
                                        </div>

                                        <div className="mb-3 rounded-2xl bg-slate-50 p-3">
                                            <p className="text-xs text-slate-500">Deal Value</p>
                                            <p className="font-bold text-slate-900">{deal.amount}</p>
                                        </div>

                                        <div className="flex items-center gap-2 text-sm text-slate-600">
                                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100">
                                                <User size={15} />
                                            </div>
                                            {deal.customer}
                                        </div>
                                    </div>
                                ))}

                                <button className="w-full rounded-2xl border border-dashed border-slate-300 py-3 text-sm font-semibold text-slate-500 hover:bg-white">
                                    + Add Card
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
