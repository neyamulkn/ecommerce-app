import { BadgePercent, Building2, CheckCircle2, Clock3, Plus, Search } from "lucide-react";
import { useState } from "react";

const pageData = {
    applications: {
        title: "Wholesale applications",
        description: "Review businesses requesting wholesale access.",
        action: "Add application",
        columns: ["Business", "Contact", "Country", "Requested group", "Status"],
        rows: [
            ["Northstar Retail Ltd.", "Ava Rahman", "Bangladesh", "Dealer", "Pending"],
            ["Metro Gadget House", "Fahim Ahmed", "Bangladesh", "Retailer", "Approved"],
            ["Nexa Distribution", "Liam Chen", "Singapore", "Distributor", "Review"],
        ],
    },
    customers: {
        title: "B2B customers",
        description: "Manage approved business accounts and negotiated access.",
        action: "Add B2B customer",
        columns: ["Company", "Customer", "Group", "Payment term", "Status"],
        rows: [
            ["Metro Gadget House", "Fahim Ahmed", "Dealer", "Net 15", "Active"],
            ["Apex Fashion", "Nusrat Jahan", "Retailer", "Pay now", "Active"],
            ["Nexa Distribution", "Liam Chen", "Distributor", "Net 30", "On hold"],
        ],
    },
    groups: {
        title: "Customer groups",
        description: "Reuse pricing, access and payment rules across customers.",
        action: "Create group",
        columns: ["Group", "Customers", "Assignment", "Payment term", "Status"],
        rows: [
            ["Retailer", "128", "Manual", "Pay now", "Active"],
            ["Dealer", "46", "Automatic", "Net 15", "Active"],
            ["Distributor", "12", "Automatic", "Net 30", "Active"],
        ],
    },
    pricing: {
        title: "Pricing rules",
        description: "Control group, category and quantity-based wholesale prices.",
        action: "Create pricing rule",
        columns: ["Rule", "Applies to", "Products", "Adjustment", "Priority"],
        rows: [
            ["Dealer electronics", "Dealer", "Electronics", "12% off", "20"],
            ["Distributor bulk", "Distributor", "All products", "18% off", "30"],
            ["Summer volume offer", "Approved customers", "Cotton T-Shirt", "Tier prices", "40"],
        ],
    },
    quotations: {
        title: "B2B quotations",
        description: "Track negotiated offers before converting them to orders.",
        action: "Create quotation",
        columns: ["Quote", "Company", "Amount", "Valid until", "Status"],
        rows: [
            ["B2B-Q-1008", "Metro Gadget House", "৳ 128,500", "12 Sep 2026", "Sent"],
            ["B2B-Q-1007", "Nexa Distribution", "৳ 426,000", "08 Sep 2026", "Accepted"],
            ["B2B-Q-1006", "Apex Fashion", "৳ 74,250", "Expired", "Expired"],
        ],
    },
    terms: {
        title: "Payment terms",
        description: "Set due dates and credit access for approved accounts.",
        action: "Add payment term",
        columns: ["Term", "Due", "Customers", "Credit check", "Status"],
        rows: [
            ["Pay now", "At checkout", "128", "Not required", "Active"],
            ["Net 15", "15 days", "46", "Required", "Active"],
            ["Net 30", "30 days", "12", "Required", "Active"],
        ],
    },
    orders: {
        title: "Wholesale orders",
        description: "Monitor B2B order value, payment and fulfilment.",
        action: "Create manual order",
        columns: ["Order", "Company", "Items", "Total", "Status"],
        rows: [
            ["#B2B-2048", "Nexa Distribution", "240", "৳ 426,000", "Processing"],
            ["#B2B-2047", "Metro Gadget House", "75", "৳ 128,500", "Awaiting payment"],
            ["#B2B-2046", "Apex Fashion", "120", "৳ 74,250", "Completed"],
        ],
    },
};

const inputClass =
    "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";

function Status({ children }) {
    const normalized = String(children).toLowerCase();
    const tone =
        normalized.includes("active") ||
        normalized.includes("approved") ||
        normalized.includes("accepted") ||
        normalized.includes("completed")
            ? "bg-emerald-50 text-emerald-700"
            : normalized.includes("hold") || normalized.includes("expired")
              ? "bg-rose-50 text-rose-700"
              : "bg-amber-50 text-amber-700";
    return (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>
            {children}
        </span>
    );
}

export function B2BWholesaleDashboard() {
    return (
        <div className="space-y-5 p-4 md:p-6">
            <PageHeading
                title="B2B & Wholesale"
                description="A single workspace for wholesale customers, pricing, quotations and orders."
            />
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Stat
                    icon={Building2}
                    label="B2B customers"
                    value="186"
                    detail="12 awaiting review"
                />
                <Stat
                    icon={BadgePercent}
                    label="Active price rules"
                    value="24"
                    detail="8 product overrides"
                />
                <Stat icon={Clock3} label="Open quotations" value="17" detail="৳ 1.28M potential" />
                <Stat
                    icon={CheckCircle2}
                    label="Wholesale revenue"
                    value="৳ 3.46M"
                    detail="+14.8% this month"
                />
            </div>
            <div className="grid gap-5 xl:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-cDarkView xl:col-span-2">
                    <div className="flex items-center justify-between">
                        <h2 className="font-semibold">Recent wholesale orders</h2>
                        <span className="text-xs text-slate-500">Static preview</span>
                    </div>
                    <DataTable
                        columns={pageData.orders.columns}
                        rows={pageData.orders.rows}
                        compact
                    />
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-cDarkView">
                    <h2 className="font-semibold">Approval pipeline</h2>
                    <div className="mt-4 space-y-4">
                        {[
                            ["New applications", "12", "bg-blue-500"],
                            ["Documents in review", "7", "bg-amber-500"],
                            ["Ready to approve", "5", "bg-emerald-500"],
                            ["On hold", "3", "bg-rose-500"],
                        ].map(([label, value, color]) => (
                            <div key={label} className="flex items-center gap-3">
                                <span className={`size-2.5 rounded-full ${color}`} />
                                <span className="flex-1 text-sm text-slate-600 dark:text-slate-300">
                                    {label}
                                </span>
                                <strong>{value}</strong>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

export function B2BManagementPage({ type }) {
    const data = pageData[type];
    return (
        <div className="space-y-5 p-4 md:p-6">
            <PageHeading title={data.title} description={data.description} action={data.action} />
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView">
                <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row dark:border-slate-700">
                    <label className="relative flex-1">
                        <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                        <input
                            className={`${inputClass} pl-9`}
                            placeholder={`Search ${data.title.toLowerCase()}...`}
                        />
                    </label>
                    <select className={`${inputClass} sm:w-44`} defaultValue="all">
                        <option value="all">All statuses</option>
                        <option value="active">Active</option>
                        <option value="pending">Pending</option>
                        <option value="disabled">Disabled</option>
                    </select>
                </div>
                <DataTable columns={data.columns} rows={data.rows} />
                <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-700">
                    <span>Showing {data.rows.length} demo records</span>
                    <span>Dynamic API will replace static data</span>
                </div>
            </div>
        </div>
    );
}

export function B2BWholesaleSettings() {
    const [settings, setSettings] = useState({
        approval: true,
        privatePrices: true,
        countryCheck: true,
        quotations: true,
    });
    const toggle = (key) => setSettings((current) => ({ ...current, [key]: !current[key] }));
    return (
        <div className="space-y-5 p-4 md:p-6">
            <PageHeading
                title="B2B & Wholesale settings"
                description="Configure the default behavior inherited by customers and products."
                action="Save settings"
            />
            <div className="grid gap-5 xl:grid-cols-2">
                <SettingsCard
                    title="Customer access"
                    description="Choose how businesses become eligible for wholesale pricing."
                >
                    <SelectField
                        label="Default wholesale access"
                        options={[
                            "Approved wholesale customers",
                            "Logged-in customers",
                            "Public wholesale",
                            "Selected customers only",
                        ]}
                    />
                    <Toggle
                        label="Require admin approval"
                        note="New business applications stay pending until reviewed."
                        checked={settings.approval}
                        onChange={() => toggle("approval")}
                    />
                    <Toggle
                        label="Hide wholesale prices"
                        note="Non-eligible visitors see regular prices only."
                        checked={settings.privatePrices}
                        onChange={() => toggle("privatePrices")}
                    />
                    <Toggle
                        label="Validate customer country"
                        note="Recheck account and shipping country during checkout."
                        checked={settings.countryCheck}
                        onChange={() => toggle("countryCheck")}
                    />
                </SettingsCard>
                <SettingsCard
                    title="Orders & quotations"
                    description="Set simple defaults for wholesale orders."
                >
                    <TextField label="Minimum order value" value="5000" />
                    <Toggle
                        label="Allow quotation requests"
                        note="Eligible customers can request negotiated prices."
                        checked={settings.quotations}
                        onChange={() => toggle("quotations")}
                    />
                </SettingsCard>
            </div>
        </div>
    );
}

function PageHeading({ title, description, action, onAction }) {
    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h1>
                <p className="mt-1 text-sm text-slate-500">{description}</p>
            </div>
            {action ? (
                <button
                    type="button"
                    onClick={onAction}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white"
                >
                    <Plus size={16} />
                    {action}
                </button>
            ) : null}
        </div>
    );
}
function Stat({ icon: Icon, label, value, detail }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-cDarkView">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
                        {value}
                    </p>
                </div>
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon size={17} />
                </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">{detail}</p>
        </div>
    );
}
function DataTable({ columns, rows, compact = false }) {
    return (
        <div className="overflow-x-auto">
            <table className={`w-full text-left text-sm ${compact ? "mt-3" : ""}`}>
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60">
                    <tr>
                        {columns.map((column) => (
                            <th key={column} className="whitespace-nowrap px-4 py-3">
                                {column}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {rows.map((row, index) => (
                        <tr
                            key={`${row[0]}-${index}`}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                            {row.map((cell, cellIndex) => (
                                <td
                                    key={`${cell}-${cellIndex}`}
                                    className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300"
                                >
                                    {cellIndex === row.length - 1 ? <Status>{cell}</Status> : cell}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
function SettingsCard({ title, description, children }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-700">
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1 text-xs text-slate-500">{description}</p>
            </div>
            <div className="space-y-4 p-5">{children}</div>
        </section>
    );
}
function Toggle({ label, note, checked, onChange }) {
    return (
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{note}</span>
            </span>
            <input
                type="checkbox"
                checked={checked}
                onChange={onChange}
                className="mt-1 size-4 accent-primary"
            />
        </label>
    );
}
function SelectField({ label, options }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{label}</span>
            <select className={inputClass}>
                {options.map((option) => (
                    <option key={option}>{option}</option>
                ))}
            </select>
        </label>
    );
}
function TextField({ label, value }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{label}</span>
            <input type="number" className={inputClass} defaultValue={value} />
        </label>
    );
}

export default B2BWholesaleDashboard;
