import { BadgePercent, PackageSearch, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import OfferCard from "../../components/OfferCard";
import OfferPagination from "../../components/OfferPagination";
import { offerStorefrontService } from "../../services/offerStorefrontService";

export default function OfferListPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [searchDraft, setSearchDraft] = useState(searchParams.get("search") || "");
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [types, setTypes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const paramsKey = searchParams.toString();

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(new URLSearchParams(paramsKey).entries());
        setLoading(true);
        setError("");
        offerStorefrontService
            .list({ ...params, per_page: 12 }, { signal: controller.signal })
            .then((payload) => {
                setItems(payload.data?.items || []);
                setMeta(payload.data?.meta || {});
                setTypes(payload.data?.filters?.benefit_types || []);
            })
            .catch((requestError) => {
                if (requestError?.code !== "ERR_CANCELED") {
                    setError(requestError.response?.data?.message || "Unable to load offers.");
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [paramsKey]);

    useEffect(() => {
        setSearchDraft(searchParams.get("search") || "");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [paramsKey, searchParams]);

    useEffect(() => {
        document.title = "Offers";
    }, []);

    const updateParam = (name, value) => {
        const next = new URLSearchParams(searchParams);
        value ? next.set(name, value) : next.delete(name);
        next.delete("page");
        setSearchParams(next);
    };
    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        page > 1 ? next.set("page", String(page)) : next.delete("page");
        setSearchParams(next);
    };

    return (
        <main className="min-h-screen bg-slate-50 pb-20 pt-28 text-slate-900">
            <section className="border-b border-slate-200 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
                    <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-blue-600">
                        <BadgePercent size={18} /> Current deals
                    </p>
                    <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
                        Offers worth exploring
                    </h1>
                    <p className="mt-3 max-w-3xl text-slate-600">
                        Browse currently available discounts, flash sales and bundles.
                    </p>
                </div>
            </section>

            <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <div className="mb-7 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(0,1fr)_220px_190px]">
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            updateParam("search", searchDraft.trim());
                        }}
                        className="relative"
                    >
                        <Search
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                            size={18}
                        />
                        <input
                            value={searchDraft}
                            onChange={(event) => setSearchDraft(event.target.value)}
                            placeholder="Search offers"
                            className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-24 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                        <button
                            type="submit"
                            className="absolute right-1 top-1 inline-flex h-9 items-center rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700"
                        >
                            Search
                        </button>
                    </form>
                    <select
                        value={searchParams.get("benefit_type") || ""}
                        onChange={(event) => updateParam("benefit_type", event.target.value)}
                        className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                    >
                        <option value="">All offer types</option>
                        {types.map((type) => (
                            <option value={type.value} key={type.value}>
                                {type.label}
                            </option>
                        ))}
                    </select>
                    <select
                        value={searchParams.get("sort") || "priority"}
                        onChange={(event) =>
                            updateParam(
                                "sort",
                                event.target.value === "priority" ? "" : event.target.value
                            )
                        }
                        className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                    >
                        <option value="priority">Recommended</option>
                        <option value="ending">Ending soon</option>
                        <option value="latest">Newest first</option>
                    </select>
                </div>

                {!loading && !error && meta.total ? (
                    <p className="mb-5 text-sm font-medium text-slate-500">
                        Showing {meta.from}-{meta.to} of {meta.total} offers
                    </p>
                ) : null}
                {error ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-700">
                        {error}
                    </div>
                ) : null}
                {loading ? <OfferGridSkeleton /> : null}
                {!loading && !error && items.length ? (
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {items.map((offer) => (
                            <OfferCard offer={offer} key={offer.id} />
                        ))}
                    </div>
                ) : null}
                {!loading && !error && !items.length ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                        <PackageSearch className="mx-auto text-slate-300" size={48} />
                        <h2 className="mt-4 text-xl font-bold">No active offers found</h2>
                        <p className="mt-2 text-sm text-slate-500">
                            Try another filter or check again later.
                        </p>
                    </div>
                ) : null}
                {!loading && !error ? (
                    <OfferPagination meta={meta} onPageChange={goToPage} label="Offer pages" />
                ) : null}
            </section>
        </main>
    );
}

function OfferGridSkeleton() {
    return (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
                <div
                    className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white"
                    key={index}
                >
                    <div className="h-40 rounded-t-2xl bg-slate-200" />
                    <div className="space-y-3 p-5">
                        <div className="h-5 w-2/3 rounded bg-slate-200" />
                        <div className="h-4 rounded bg-slate-100" />
                        <div className="h-4 w-1/2 rounded bg-slate-100" />
                    </div>
                </div>
            ))}
        </div>
    );
}
