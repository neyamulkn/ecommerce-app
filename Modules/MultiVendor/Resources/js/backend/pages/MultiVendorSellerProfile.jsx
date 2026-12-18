import {
    ArrowLeft,
    CreditCard,
    Mail,
    Package,
    Pencil,
    Phone,
    ShoppingBag,
    Store,
    UserRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import { Button } from "@backend/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@backend/components/ui/tabs";
import useCan from "@backend/hooks/useCan";

import { sellerService } from "../services/sellerService";
import SellerOverviewTab from "./seller-profile/SellerOverviewTab";
import SellerOrdersTab from "./seller-profile/SellerOrdersTab";
import SellerPaymentsTab from "./seller-profile/SellerPaymentsTab";
import SellerProductsTab from "./seller-profile/SellerProductsTab";

const base = "/admin/multi-vendor/sellers";
const statusClasses = {
    active: "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200",
    pending: "bg-amber-100 text-amber-700 ring-1 ring-amber-200",
    inactive: "bg-slate-100 text-slate-600",
};

function ContactRow({ icon: Icon, label, value }) {
    return (
        <div className="flex items-start gap-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-slate-400" />
            <div className="min-w-0">
                <p className="text-xs text-slate-400">{label}</p>
                <p className="break-words text-sm font-medium text-slate-700">{value || "—"}</p>
            </div>
        </div>
    );
}

export default function MultiVendorSellerProfile() {
    const { id } = useParams();
    const can = useCan();
    const [searchParams, setSearchParams] = useSearchParams();
    const [seller, setSeller] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const tabs = useMemo(
        () =>
            [
                { key: "overview", label: "Overview", icon: UserRound, allowed: true },
                {
                    key: "products",
                    label: "Products",
                    icon: Package,
                    badge: seller?.products_count,
                    allowed: can("ecommerce-products"),
                },
                {
                    key: "orders",
                    label: "Orders",
                    icon: ShoppingBag,
                    badge: seller?.orders_count,
                    allowed: can("ecommerce-orders"),
                },
                {
                    key: "payments",
                    label: "Payments",
                    icon: CreditCard,
                    allowed: can("multi-vendor-finance"),
                },
            ].filter((tab) => tab.allowed),
        [can, seller?.orders_count, seller?.products_count]
    );
    const requestedTab = searchParams.get("tab") || "overview";
    const activeTab = tabs.some((tab) => tab.key === requestedTab) ? requestedTab : "overview";

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerService
            .show(id)
            .then(({ data }) => active && setSeller(data.data))
            .catch(() => active && setError("Unable to load this seller profile."))
            .finally(() => active && setLoading(false));

        return () => {
            active = false;
        };
    }, [id]);

    const changeTab = (nextTab) => {
        const next = new URLSearchParams(searchParams);
        if (nextTab === "overview") next.delete("tab");
        else next.set("tab", nextTab);
        setSearchParams(next, { replace: true });
    };

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                Loading seller profile...
            </div>
        );
    }
    if (error || !seller) {
        return (
            <div className="flex h-64 flex-col items-center justify-center gap-3">
                <p role="alert" className="text-sm text-red-700">
                    {error || "Seller profile not found."}
                </p>
                <Button asChild size="sm" variant="outline">
                    <Link to={base}>Back to sellers</Link>
                </Button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50/60 p-4 md:p-6">
            <PageTitle title={`${seller.display_name} | Seller Profile`} />
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="-ml-3 gap-1.5 text-slate-500 hover:text-slate-900"
                    >
                        <Link to={base}>
                            <ArrowLeft className="size-4" /> Back to Sellers
                        </Link>
                    </Button>
                    <h1 className="mt-2 text-xl font-bold text-slate-900">Seller Details</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        View seller products, orders, payments, and account information.
                    </p>
                </div>
                {can("multi-vendor-sellers-edit") ? (
                    <Button asChild size="sm" className="gap-1.5">
                        <Link to={`${base}/${seller.id}/edit`}>
                            <Pencil className="size-4" /> Edit Seller
                        </Link>
                    </Button>
                ) : null}
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                <aside className="shrink-0 space-y-4 lg:w-72 xl:w-80">
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="h-16 bg-gradient-to-r from-slate-700 to-slate-900" />
                        <div className="-mt-8 flex flex-col items-center px-4 pb-5">
                            <span className="grid size-16 place-items-center rounded-full bg-white text-slate-700 ring-4 ring-white shadow-md">
                                <Store className="size-8" />
                            </span>
                            <h2 className="mt-2 text-center text-base font-bold text-slate-900">
                                {seller.display_name}
                            </h2>
                            <p className="mt-1 text-xs text-slate-400">/{seller.slug}</p>
                            <span
                                className={`mt-2 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusClasses[seller.status] || "bg-slate-100 text-slate-600"}`}
                            >
                                {seller.status}
                            </span>
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
                            Contact
                        </p>
                        <div className="space-y-3">
                            <ContactRow icon={Mail} label="Business email" value={seller.contact_email} />
                            <ContactRow icon={Phone} label="Business phone" value={seller.contact_phone} />
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
                            Linked account
                        </p>
                        <ContactRow icon={UserRound} label="Account" value={seller.user?.name} />
                        <p className="mt-3 break-words text-xs text-slate-500">
                            {seller.user?.email || "No email"} · {seller.user?.status || "Unknown"}
                        </p>
                    </div>
                </aside>

                <main className="min-w-0 flex-1">
                    <Tabs value={activeTab} onValueChange={changeTab}>
                        <div className="mb-4 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
                            <TabsList className="h-auto min-w-max justify-start gap-1 bg-transparent p-0">
                                {tabs.map(({ key, label, icon: Icon, badge }) => (
                                    <TabsTrigger
                                        key={key}
                                        value={key}
                                        className="group h-10 gap-2 rounded-lg px-3 text-slate-600 hover:bg-slate-50 hover:text-slate-950 data-[state=active]:bg-slate-950 data-[state=active]:text-white"
                                    >
                                        <Icon className="size-4" />
                                        <span>{label}</span>
                                        {Number(badge) > 0 ? (
                                            <span className="ml-0.5 rounded-full bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white group-data-[state=active]:bg-white group-data-[state=active]:text-slate-900">
                                                {badge}
                                            </span>
                                        ) : null}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        </div>

                        {activeTab === "overview" ? (
                            <SellerOverviewTab seller={seller} onTabChange={changeTab} tabs={tabs} />
                        ) : null}
                        {activeTab === "products" ? <SellerProductsTab sellerId={seller.id} /> : null}
                        {activeTab === "orders" ? <SellerOrdersTab sellerId={seller.id} /> : null}
                        {activeTab === "payments" ? <SellerPaymentsTab sellerId={seller.id} /> : null}
                    </Tabs>
                </main>
            </div>
        </div>
    );
}
