import {
    BriefcaseBusiness,
    CalendarDays,
    CircleDollarSign,
    Filter,
    Mail,
    Phone,
    Plus,
    Search,
    User,
} from "lucide-react";

const deals = [
    {
        id: "OPP-2026-001",
        title: "Corporate Laptop Bulk Order",
        customer: "Hasan Ali",
        phone: "+8801712345678",
        email: "hasan@example.com",
        module: "Electronics",
        value: "৳ 12,50,000",
        stage: "Negotiation",
        probability: "75%",
        owner: "Sales Team A",
        expectedClose: "30 Jun 2026",
        source: "Facebook Lead",
    },
    {
        id: "OPP-2026-002",
        title: "Office Furniture Supply",
        customer: "Karim Traders",
        phone: "+8801811112222",
        email: "karim@traders.com",
        module: "Fashion",
        value: "৳ 8,40,000",
        stage: "Quotation Sent",
        probability: "60%",
        owner: "Nadia Akter",
        expectedClose: "25 Jun 2026",
        source: "Website",
    },
    {
        id: "OPP-2026-003",
        title: "Seasonal Fashion Wholesale",
        customer: "Rahim Uddin",
        phone: "+8801912345678",
        email: "rahim@example.com",
        module: "Home & Living",
        value: "৳ 1,80,000",
        stage: "Interested",
        probability: "40%",
        owner: "Sales Team B",
        expectedClose: "28 Jun 2026",
        source: "Referral",
    },
];

const stats = [
    { title: "Total Opportunities", value: "248", icon: BriefcaseBusiness },
    { title: "Pipeline Value", value: "৳ 4.8Cr", icon: CircleDollarSign },
    { title: "Expected Closing", value: "৳ 1.2Cr", icon: CalendarDays },
    { title: "Won This Month", value: "46", icon: User },
];

function Badge({ children }) {
    const colors = {
        Interested: "bg-blue-50 text-blue-700",
        "Quotation Sent": "bg-amber-50 text-amber-700",
        Negotiation: "bg-purple-50 text-purple-700",
        Won: "bg-emerald-50 text-emerald-700",
        Lost: "bg-rose-50 text-rose-700",
    };

    return (
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${colors[children] || "bg-slate-100 text-slate-700"}`}>
            {children}
        </span>
    );
}

export default function DealsOpportunitiesPage() {
    return (
        <div className="min-h-screen">
            <div className="mb-6 flex items-start justify-between">
                <div>
                    <p className="text-sm font-semibold text-indigo-600">CRM Sales</p>
                    <h1 className="text-2xl font-bold text-slate-900">Deals & Opportunities</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Track potential sales before quotation, order and invoice.
                    </p>
                </div>

                <button className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
                    <Plus size={16} />
                    New Opportunity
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

            <div className="mb-5 flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
                <div className="relative w-full md:max-w-md">
                    <Search className="absolute left-3 top-3 text-slate-400" size={18} />
                    <input
                        placeholder="Search opportunity, customer, phone..."
                        className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
                    />
                </div>

                <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                    <Filter size={16} />
                    Filter
                </button>
            </div>

            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500">
                        <tr>
                            <th className="px-5 py-4">Opportunity</th>
                            <th className="px-5 py-4">Customer</th>
                            <th className="px-5 py-4">Module</th>
                            <th className="px-5 py-4">Value</th>
                            <th className="px-5 py-4">Stage</th>
                            <th className="px-5 py-4">Probability</th>
                            <th className="px-5 py-4">Owner</th>
                            <th className="px-5 py-4">Action</th>
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                        {deals.map((deal) => (
                            <tr key={deal.id} className="hover:bg-slate-50">
                                <td className="px-5 py-4">
                                    <p className="font-semibold text-slate-900">{deal.title}</p>
                                    <p className="text-xs text-slate-500">{deal.id} • Close: {deal.expectedClose}</p>
                                </td>

                                <td className="px-5 py-4">
                                    <p className="font-medium text-slate-800">{deal.customer}</p>
                                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                                        <span className="inline-flex items-center gap-1"><Phone size={12} /> {deal.phone}</span>
                                        <span className="inline-flex items-center gap-1"><Mail size={12} /> {deal.email}</span>
                                    </div>
                                </td>

                                <td className="px-5 py-4 text-slate-600">{deal.module}</td>
                                <td className="px-5 py-4 font-semibold text-slate-900">{deal.value}</td>
                                <td className="px-5 py-4"><Badge>{deal.stage}</Badge></td>
                                <td className="px-5 py-4 text-slate-600">{deal.probability}</td>
                                <td className="px-5 py-4 text-slate-600">{deal.owner}</td>
                                <td className="px-5 py-4">
                                    <button className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
                                        View
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
