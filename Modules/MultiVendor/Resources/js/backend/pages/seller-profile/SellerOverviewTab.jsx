import { CreditCard, Mail, Package, ShoppingBag, UserRound } from "lucide-react";

const cards = [
    { key: "products", label: "Products", icon: Package, countKey: "products_count" },
    { key: "orders", label: "Orders", icon: ShoppingBag, countKey: "orders_count" },
    { key: "payments", label: "Payments", icon: CreditCard },
];

export default function SellerOverviewTab({ seller, onTabChange, tabs }) {
    const allowed = new Set(tabs.map((tab) => tab.key));

    return (
        <div className="space-y-4">
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {cards
                    .filter((card) => allowed.has(card.key))
                    .map(({ key, label, icon: Icon, countKey }) => (
                        <button
                            key={key}
                            type="button"
                            title={`Open seller ${label.toLowerCase()}`}
                            onClick={() => onTabChange(key)}
                            className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 hover:shadow"
                        >
                            <span className="flex items-center justify-between gap-3">
                                <span className="rounded-lg bg-slate-100 p-2 text-slate-600">
                                    <Icon className="size-5" />
                                </span>
                                {countKey ? (
                                    <strong className="text-2xl text-slate-900">
                                        {Number(seller[countKey] || 0).toLocaleString()}
                                    </strong>
                                ) : null}
                            </span>
                            <span className="mt-3 block text-sm font-semibold text-slate-800">
                                {label}
                            </span>
                            <span className="mt-1 block text-xs text-slate-500">
                                View seller {label.toLowerCase()}
                            </span>
                        </button>
                    ))}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">Account summary</h2>
                <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-3">
                    <Summary icon={UserRound} label="Account owner" value={seller.user?.name} />
                    <Summary icon={Mail} label="Login email" value={seller.user?.email} />
                    <Summary
                        icon={UserRound}
                        label="Account status"
                        value={seller.user?.status}
                        capitalize
                    />
                </div>
            </section>
        </div>
    );
}

function Summary({ icon: Icon, label, value, capitalize = false }) {
    return (
        <div className="flex items-start gap-3">
            <Icon className="mt-0.5 size-4 text-slate-400" />
            <div>
                <p className="text-xs text-slate-500">{label}</p>
                <p className={`mt-1 text-sm font-semibold text-slate-900 ${capitalize ? "capitalize" : ""}`}>
                    {value || "—"}
                </p>
            </div>
        </div>
    );
}
