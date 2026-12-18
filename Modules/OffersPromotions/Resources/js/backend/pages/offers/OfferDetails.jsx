import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import RichTextContent from "@backend/components/text-editor/RichTextContent";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { offerService } from "../../services/offerService";

const OfferProductEntries = lazy(() => import("./OfferProductEntries"));
const OfferMatchingProducts = lazy(() => import("./components/OfferMatchingProducts"));
const OfferSellersTab = lazy(() => import("./components/OfferSellersTab"));
const OfferUsageTab = lazy(() => import("./components/OfferUsageTab"));
const base = "/admin/offers-promotions/offers";

const scopeLabels = {
    all: "All products",
    products: "Selected products",
    categories: "Selected categories",
    collections: "Selected collections",
};

const customerLabels = {
    everyone: "Everyone",
    registered: "Signed-in customers",
    customers: "Selected customers",
    audiences: "Saved audiences",
    custom: "Custom conditions",
};

function dateLabel(value) {
    return value ? formatDateTime(value) : "No end time";
}

function priceRule(offer) {
    if (offer.benefit_type === "bundle_price" && offer.settings?.bundle_price) {
        return `Bundle price ${formatCurrency(offer.settings.bundle_price)}`;
    }
    if (offer.pricing_mode === "fixed_price") {
        return `Fixed price ${formatCurrency(offer.fixed_offer_price)}`;
    }
    if (offer.pricing_mode === "price_range") {
        return `${formatCurrency(offer.minimum_offer_price)}–${formatCurrency(offer.maximum_offer_price)} per product`;
    }
    if (offer.pricing_mode === "discount_range") {
        return `${offer.settings?.minimum_seller_discount_percent}%–${offer.settings?.maximum_seller_discount_percent}% per product`;
    }
    return offer.discount_type === "percentage"
        ? `${offer.discount_value}% discount`
        : `${formatCurrency(offer.discount_value)} discount`;
}

export default function OfferDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const can = useCan();
    const [offer, setOffer] = useState(null);
    const [activeTab, setActiveTab] = useState("overview");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [productView, setProductView] = useState({ key: 0, status: "", sellerId: null });
    const [addProductRequest, setAddProductRequest] = useState(0);

    const loadOffer = useCallback(() => {
        offerService
            .summary(id)
            .then(({ data }) => {
                setError("");
                setOffer(data.data);
            })
            .catch(() => setError("Unable to load this offer."))
            .finally(() => setLoading(false));
    }, [id]);

    useEffect(() => {
        let active = true;
        setLoading(true);
        offerService
            .summary(id)
            .then(({ data }) => active && setOffer(data.data))
            .catch(() => active && setError("Unable to load this offer."))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [id]);

    const activate = async () => {
        setSaving(true);
        try {
            await offerService.updateStatus(id, "active");
            toastNotify.success("Offer activated.");
            loadOffer();
        } catch (requestError) {
            toastNotify.error(
                Object.values(requestError.response?.data?.errors || {}).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to activate offer."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading)
        return <div className="animate-pulse rounded-xl bg-slate-100 p-12">Loading offer…</div>;
    if (error || !offer) {
        return (
            <p role="alert" className="rounded-xl bg-red-50 p-5 text-red-700">
                {error || "Offer not found."}
            </p>
        );
    }

    const productBenefits = !["free_shipping", "cashback", "spend_save"].includes(
        offer.benefit_type
    );
    const hasProductsTab =
        offer.participation_required || offer.product_scope !== "all" || productBenefits;
    const tabs = [
        { value: "overview", label: "Overview", icon: "LayoutDashboard" },
        ...(hasProductsTab
            ? [
                  {
                      value: "products",
                      label: "Products",
                      icon: "Package",
                      badge: offer.participation_required ? String(offer.product_count ?? 0) : null,
                  },
              ]
            : []),
        ...(offer.seller_tab_enabled
            ? [
                  {
                      value: "sellers",
                      label: "Sellers",
                      icon: "Store",
                      badge: String(offer.seller_count ?? 0),
                  },
              ]
            : []),
        { value: "usage", label: "Usage", icon: "ShoppingBag" },
    ];

    const openProducts = ({ status = "", sellerId = null } = {}) => {
        setProductView((current) => ({ key: current.key + 1, status, sellerId }));
        setActiveTab("products");
        navigate({ search: "?tab=products" }, { replace: true });
    };
    const openAddProducts = () => {
        setActiveTab("products");
        navigate({ search: "?tab=products" }, { replace: true });
        setAddProductRequest((request) => request + 1);
    };

    return (
        <div className="mx-auto max-w-6xl space-y-5">
            <PageTitle title={offer.name} />
            <div className="rounded-xl border border-slate-200 bg-white px-5 pt-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5">
                    <div className="min-w-0">
                        <Link to={base} className="text-sm text-blue-600 hover:underline">
                            ← All offers
                        </Link>
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                            <h1 className="text-2xl font-bold text-slate-900">{offer.name}</h1>
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700">
                                {offer.display_status || offer.status}
                            </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {priceRule(offer)} · {offer.sale_mode_label}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                            {dateLabel(offer.starts_at)} → {dateLabel(offer.ends_at)}
                        </p>
                    </div>
                    {can("offers-promotions-offers-edit") ? (
                        <div className="flex flex-wrap gap-2">
                            {offer.participation_required && hasProductsTab ? (
                                <Button type="button" onClick={openAddProducts}>
                                    Add products
                                </Button>
                            ) : null}
                            <Button variant="outline" asChild>
                                <Link to={`${base}/${id}/edit`}>Edit offer</Link>
                            </Button>
                            {["draft", "paused"].includes(offer.status) ? (
                                <Button type="button" disabled={saving} onClick={activate}>
                                    Activate offer
                                </Button>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </div>

            <TabsPage tabs={tabs} activeTab={activeTab} setActiveTab={setActiveTab} urlParam="tab">
                <TabsContent value="overview">
                    {offer.pending_product_count > 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                            <span>
                                {offer.pending_product_count} products are waiting for approval.
                            </span>
                            <button
                                type="button"
                                className="font-semibold text-amber-900 hover:underline"
                                onClick={() => openProducts({ status: "pending" })}
                            >
                                Review products
                            </button>
                        </div>
                    ) : null}
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                        <h2 className="font-semibold text-slate-900">Offer summary</h2>
                        <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                            {[
                                ["Benefit", priceRule(offer)],
                                ["Status", offer.display_status || offer.status],
                                [
                                    "Schedule",
                                    `${dateLabel(offer.starts_at)} → ${dateLabel(offer.ends_at)}`,
                                ],
                                [
                                    "Products",
                                    offer.participation_required
                                        ? `${offer.product_count} approved`
                                        : scopeLabels[offer.product_scope],
                                ],
                                [
                                    "Customers",
                                    customerLabels[offer.customer_scope] || offer.customer_scope,
                                ],
                                [
                                    "Coupons",
                                    offer.allow_coupons ? "Allowed" : "Not allowed on offer prices",
                                ],
                            ].map(([label, value]) => (
                                <div key={label}>
                                    <dt className="text-sm text-slate-500">{label}</dt>
                                    <dd className="mt-1 font-semibold capitalize text-slate-900">
                                        {value || "—"}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                    <div>
                        <h2 className="mb-3 font-semibold text-slate-900">Performance</h2>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                            {[
                                [
                                    "Products",
                                    offer.participation_required
                                        ? (offer.product_count ?? 0)
                                        : scopeLabels[offer.product_scope] || "Rule based",
                                ],
                                ...(offer.seller_tab_enabled
                                    ? [["Sellers", offer.seller_count ?? 0]]
                                    : []),
                                ["Orders", offer.order_count ?? 0],
                                ["Units used", offer.units_used ?? 0],
                                ["Discount given", formatCurrency(offer.discount_total || 0)],
                            ].map(([label, value]) => (
                                <div
                                    key={label}
                                    className="rounded-xl border border-slate-200 bg-white p-4"
                                >
                                    <p className="text-sm text-slate-500">{label}</p>
                                    <p className="mt-1 text-xl font-semibold text-slate-900">
                                        {value}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                    {offer.seller_tab_enabled ? (
                        <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <h2 className="font-semibold text-slate-900">Seller participation</h2>
                            <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                <div>
                                    <dt className="text-sm text-slate-500">Mode</dt>
                                    <dd className="mt-1 font-semibold capitalize text-slate-900">
                                        {(
                                            offer.settings?.seller_participation_mode || "open"
                                        ).replaceAll("_", " ")}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-slate-500">Approval</dt>
                                    <dd className="mt-1 font-semibold text-slate-900">
                                        {offer.approval_required ? "Required" : "Automatic"}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-slate-500">Minimum discount</dt>
                                    <dd className="mt-1 font-semibold text-slate-900">
                                        {offer.settings?.minimum_discount_percent
                                            ? `${offer.settings.minimum_discount_percent}%`
                                            : "Not set"}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-sm text-slate-500">Submission deadline</dt>
                                    <dd className="mt-1 font-semibold text-slate-900">
                                        {offer.settings?.submission_deadline
                                            ? dateLabel(offer.settings.submission_deadline)
                                            : "No deadline"}
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    ) : null}
                    {offer.description ? (
                        <div className="rounded-xl border border-slate-200 bg-white p-5">
                            <h2 className="font-semibold text-slate-900">Description</h2>
                            <RichTextContent
                                value={offer.description}
                                className="mt-3 text-sm text-slate-700"
                            />
                        </div>
                    ) : null}
                </TabsContent>
                {hasProductsTab ? (
                    <TabsContent value="products">
                        <Suspense
                            fallback={
                                <p className="p-6 text-sm text-slate-500">Loading products…</p>
                            }
                        >
                            {activeTab === "products" ? (
                                offer.participation_required ? (
                                    <OfferProductEntries
                                        key={productView.key}
                                        embedded
                                        initialStatus={productView.status}
                                        sellerId={productView.sellerId}
                                        onClearSeller={() => openProducts()}
                                        onChanged={loadOffer}
                                        addProductRequest={addProductRequest}
                                    />
                                ) : (
                                    <OfferMatchingProducts offer={offer} />
                                )
                            ) : null}
                        </Suspense>
                    </TabsContent>
                ) : null}
                {offer.seller_tab_enabled ? (
                    <TabsContent value="sellers">
                        <Suspense
                            fallback={
                                <p className="p-6 text-sm text-slate-500">Loading sellers…</p>
                            }
                        >
                            {activeTab === "sellers" ? (
                                <OfferSellersTab
                                    offerId={offer.id}
                                    onViewProducts={(sellerId, status = "") =>
                                        openProducts({ sellerId, status })
                                    }
                                />
                            ) : null}
                        </Suspense>
                    </TabsContent>
                ) : null}
                <TabsContent value="usage">
                    <Suspense
                        fallback={<p className="p-6 text-sm text-slate-500">Loading usage…</p>}
                    >
                        {activeTab === "usage" ? <OfferUsageTab offerId={offer.id} /> : null}
                    </Suspense>
                </TabsContent>
            </TabsPage>
        </div>
    );
}
