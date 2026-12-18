import { ArrowRight, CheckCircle2, MapPin, ShieldCheck, ShoppingBag, UserRound } from "lucide-react";
import { Link } from "react-router-dom";

import CustomerAvatar from "../components/CustomerAvatar";
import { useCustomerAuth } from "../context/CustomerAuthContext";

export default function Dashboard() {
    const { customer } = useCustomerAuth();
    const profile = customer?.customer || {};
    const completed = [
        profile.first_name,
        customer?.email,
        customer?.phone,
        profile.present_address,
        profile.present_country,
    ].filter(Boolean).length;
    const completion = Math.round((completed / 5) * 100);

    return (
        <div className="space-y-6">
            <section className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="flex min-w-0 items-center gap-4">
                    <CustomerAvatar customer={customer} className="size-14 text-base" />
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-blue-700">Welcome back</p>
                        <h2 className="truncate text-[22px] font-bold text-slate-900">
                            Hello, {profile.first_name || customer?.name}
                        </h2>
                        <p className="mt-0.5 hidden text-sm text-slate-500 sm:block">
                            Your orders and account details in one place.
                        </p>
                    </div>
                </div>
                {/* A complete profile leaves the orders as the next step. */}
                <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:flex">
                    <Link
                        to={completion < 100 ? "/account/profile" : "/account/orders"}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
                    >
                        {completion < 100 ? "Complete profile" : "My orders"} <ArrowRight size={17} className="hidden sm:block" />
                    </Link>
                    <a
                        href="/"
                        className="inline-flex items-center justify-center whitespace-nowrap rounded-xl border border-blue-600 bg-white px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-50"
                    >
                        Continue shopping
                    </a>
                </div>
            </section>

            <OrdersShortcut />

            <div className="grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-bold text-slate-900">Account readiness</h3>
                            <p className="mt-1 text-sm text-slate-500">
                                Keep these details updated for a smoother experience.
                            </p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700">
                            {completion}%
                        </span>
                    </div>
                    <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                            className="h-full rounded-full bg-blue-600 transition-all"
                            style={{ width: `${completion}%` }}
                        />
                    </div>
                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                        <StatusItem
                            icon={UserRound}
                            label="Personal details"
                            done={Boolean(profile.first_name && customer?.email)}
                        />
                        <StatusItem
                            icon={MapPin}
                            label="Delivery address"
                            done={Boolean(profile.present_address && profile.present_country)}
                        />
                        <StatusItem icon={ShieldCheck} label="Secure login" done />
                        <StatusItem
                            icon={CheckCircle2}
                            label="Active account"
                            done={customer?.status === "active"}
                        />
                    </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <h3 className="text-lg font-bold text-slate-900">Account details</h3>
                    <dl className="mt-5 space-y-4 text-sm">
                        <Detail label="Customer ID" value={profile.customer_code || "—"} />
                        <Detail label="Email" value={customer?.email || "—"} />
                        <Detail label="Phone" value={customer?.phone || "Not added"} />
                        <Detail
                            label="Account type"
                            value={profile.customer_type === "company" ? "Company" : "Individual"}
                        />
                    </dl>
                </section>
            </div>
        </div>
    );
}

/** A way to the customer's orders. */
function OrdersShortcut() {
    return (
        <Link to="/account/orders" className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-300">
            <span className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-blue-50 text-blue-600"><ShoppingBag size={20} /></span>
                <span>
                    <span className="block font-bold text-slate-900">My orders</span>
                    <span className="text-sm text-slate-500">Track your orders, deliveries and returns.</span>
                </span>
            </span>
            <ArrowRight size={18} className="text-slate-400" />
        </Link>
    );
}

function StatusItem({ icon: Icon, label, done }) {
    return (
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
            <span
                className={`grid h-9 w-9 place-items-center rounded-lg ${done ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
            >
                <Icon size={18} />
            </span>
            <span>
                <span className="block text-sm font-semibold text-slate-700">{label}</span>
                <span className="text-xs text-slate-400">
                    {done ? "Complete" : "Needs attention"}
                </span>
            </span>
        </div>
    );
}

function Detail({ label, value }) {
    return (
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
            <dt className="shrink-0 text-slate-500">{label}</dt>
            <dd className="min-w-0 break-words text-right font-semibold text-slate-800">{value}</dd>
        </div>
    );
}
