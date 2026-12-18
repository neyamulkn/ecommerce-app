import { Clock3, PackageSearch, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import { formatDateTime } from "@frontend/utils/frontendDateTimeFormat";
import ProductCard from "@module/Ecommerce/Resources/js/frontend/components/ProductCard";
import { resolveStorefrontCurrency } from "@module/Ecommerce/Resources/js/frontend/utils/storefrontProduct";
import { sanitizeHtml } from "@backend/components/text-editor/utils/html";

import OfferPagination from "../../components/OfferPagination";
import { offerStorefrontService } from "../../services/offerStorefrontService";

function ProductCardSkeleton() {
    return (
        <div className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="aspect-square bg-slate-100" />
            <div className="space-y-3 p-4">
                <div className="h-4 w-24 rounded bg-slate-100" />
                <div className="h-5 rounded bg-slate-200" />
                <div className="h-7 w-28 rounded bg-slate-100" />
            </div>
        </div>
    );
}

export default function OfferDetailsPage() {
    const { slug } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const frontendSettings = useOptionalFrontendSettings();
    const currency = resolveStorefrontCurrency(frontendSettings);
    const [searchDraft, setSearchDraft] = useState(searchParams.get("search") || "");
    const [offer, setOffer] = useState(null);
    const [products, setProducts] = useState([]);
    const [pagination, setPagination] = useState({
        current_page: 1,
        last_page: 1,
        total: 0,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const paramsKey = searchParams.toString();

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(new URLSearchParams(paramsKey).entries());

        setLoading(true);
        setError("");
        offerStorefrontService
            .show(slug, { ...params, per_page: 24 }, { signal: controller.signal })
            .then(({ data }) => {
                setOffer(data.data?.offer || null);
                setProducts(data.data?.products || []);
                setPagination(data.data?.pagination || {});
            })
            .catch((requestError) => {
                if (requestError?.code !== "ERR_CANCELED") {
                    setError(
                        requestError.response?.status === 404
                            ? "This offer is unavailable or not available for your account."
                            : requestError.response?.data?.message || "Unable to load this offer."
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [slug, paramsKey]);

    useEffect(() => {
        setSearchDraft(searchParams.get("search") || "");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [paramsKey, searchParams]);

    useEffect(() => {
        document.title = offer?.name || "Offer";
    }, [offer?.name]);

    const submitSearch = (event) => {
        event.preventDefault();
        const next = new URLSearchParams(searchParams);
        const search = searchDraft.trim();
        search ? next.set("search", search) : next.delete("search");
        next.delete("page");
        setSearchParams(next);
    };

    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        if (page > 1) next.set("page", String(page));
        else next.delete("page");
        setSearchParams(next);
    };

    return (
        <main className="min-h-screen bg-slate-50 pb-20 pt-28 text-slate-900">
            <section className="border-b border-slate-200 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
                    <p className="text-sm font-bold uppercase tracking-[0.2em] text-blue-600">
                        Special offer
                    </p>
                    <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
                        {offer?.name || (loading ? "Loading offer..." : "Offer")}
                    </h1>
                    {offer?.description ? (
                        <div
                            className="prose mt-3 max-w-3xl text-slate-600"
                            dangerouslySetInnerHTML={{ __html: sanitizeHtml(offer.description) }}
                        />
                    ) : null}
                    {offer?.login_required ? (
                        <p className="mt-4 text-sm font-medium text-blue-800">
                            Product prices below exclude this offer discount.{" "}
                            <Link
                                to={`/login?from=${encodeURIComponent(`/offers/${slug}`)}`}
                                className="font-bold underline hover:text-blue-600"
                            >
                                Sign in to check your offer price
                            </Link>
                            .
                        </p>
                    ) : null}
                    {offer?.ends_at ? (
                        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-800">
                            <Clock3 size={16} /> Ends {formatDate(offer.ends_at)}
                        </p>
                    ) : null}
                </div>
            </section>

            <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <div className="mb-7 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
                    <form onSubmit={submitSearch} className="relative flex-1">
                        <Search
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            size={18}
                        />
                        <input
                            value={searchDraft}
                            onChange={(event) => setSearchDraft(event.target.value)}
                            placeholder="Search products in this offer"
                            className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-28 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                        <button
                            type="submit"
                            className="absolute right-1 top-1 inline-flex h-9 items-center rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700"
                        >
                            Search
                        </button>
                    </form>
                    <select
                        value={searchParams.get("sort") || "latest"}
                        onChange={(event) => {
                            const next = new URLSearchParams(searchParams);
                            event.target.value === "latest"
                                ? next.delete("sort")
                                : next.set("sort", event.target.value);
                            next.delete("page");
                            setSearchParams(next);
                        }}
                        className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                    >
                        <option value="latest">Newest first</option>
                        <option value="name">Product name</option>
                    </select>
                </div>

                {!loading && !error && pagination.total ? (
                    <p className="mb-5 text-sm font-medium text-slate-500">
                        Showing {pagination.from}-{pagination.to} of {pagination.total} products
                    </p>
                ) : null}

                {error ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-700">
                        {error}
                    </div>
                ) : loading ? (
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {Array.from({ length: 8 }).map((_, index) => (
                            <ProductCardSkeleton key={index} />
                        ))}
                    </div>
                ) : products.length ? (
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {products.map((product) => (
                            <ProductCard key={product.id} product={product} currency={currency} />
                        ))}
                    </div>
                ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                        <PackageSearch className="mx-auto text-slate-300" size={48} />
                        <h2 className="mt-4 text-xl font-bold">No offer products found</h2>
                        <p className="mt-2 text-sm text-slate-500">
                            Try changing your search or check this offer again later.
                        </p>
                    </div>
                )}

                {!loading && !error ? (
                    <OfferPagination
                        meta={pagination}
                        onPageChange={goToPage}
                        label="Offer product pages"
                    />
                ) : null}
            </section>
        </main>
    );
}

function formatDate(value) {
    return formatDateTime(value);
}
