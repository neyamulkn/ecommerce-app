import { Heart, MapPin, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { removeFromWishlist } from "@frontend/hooks/useWishlist";

import customerApi from "../api/axios";

const TYPE_LABELS = { product: "Product" };

const money = (value, currency) => {
    try {
        return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
    } catch {
        return `${currency} ${Math.round(value)}`;
    }
};

function CardSkeleton() {
    return (
        <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-slate-200 bg-white motion-safe:animate-pulse">
            <div className="h-40 bg-slate-100" />
            <div className="space-y-3 p-4">
                <div className="h-4 w-3/4 rounded bg-slate-100" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
                <div className="h-5 w-1/3 rounded bg-slate-100" />
            </div>
        </div>
    );
}

/** The products the customer saved with the heart button anywhere on the site. */
export default function Wishlist() {
    const [state, setState] = useState({ status: "loading", items: [] });

    useEffect(() => {
        let active = true;

        customerApi.get("/wishlist", { params: { details: 1 } })
            .then((response) => active && setState({ status: "ready", items: response.data?.data?.items || [] }))
            .catch(() => active && setState({ status: "error", items: [] }));

        return () => {
            active = false;
        };
    }, []);

    const remove = (item) => {
        setState((current) => ({ ...current, items: current.items.filter((entry) => entry.key !== item.key) }));
        removeFromWishlist(item.type, item.id);
    };

    return (
        <div className="space-y-6">
            <p className="text-sm text-slate-500">
                Products you saved with the heart button. They stay on your account on every device.
            </p>

            {state.status === "error" ? (
                <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
                    Your wishlist could not be loaded right now. Please try again.
                </p>
            ) : null}

            {state.status === "ready" && state.items.length === 0 ? (
                <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                    <Heart size={28} className="mx-auto text-slate-300" />
                    <h3 className="mt-3 font-bold text-slate-900">Nothing saved yet</h3>
                    <p className="mt-1 text-sm text-slate-500">Tap the heart on a product to keep it here.</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                        <a href="/products" className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500">Browse products</a>
                    </div>
                </section>
            ) : null}

            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy={state.status === "loading"}>
                {state.status === "loading" ? Array.from({ length: 3 }, (_, index) => <CardSkeleton key={index} />) : null}
                {state.items.map((item) => (
                    <article key={item.key} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <a href={item.url} className="block">
                            <div className="relative h-40 bg-slate-100">
                                {item.image ? <img src={item.image} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" /> : null}
                                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-slate-700">
                                    {TYPE_LABELS[item.type] || item.type}
                                </span>
                            </div>
                            <div className="p-4">
                                <h3 className="line-clamp-2 font-bold text-slate-900 group-hover:text-blue-700">{item.title}</h3>
                                {item.location ? (
                                    <p className="mt-1 flex items-center gap-1 text-sm text-slate-500"><MapPin size={14} /> {item.location}</p>
                                ) : null}
                                {item.price ? (
                                    <p className="mt-3 text-sm text-slate-500">
                                        From{" "}
                                        {item.compare_price ? <s className="mr-1 text-slate-400">{money(item.compare_price, item.currency)}</s> : null}
                                        <strong className="text-base text-slate-900">{money(item.price, item.currency)}</strong>
                                    </p>
                                ) : null}
                            </div>
                        </a>
                        <button
                            type="button"
                            onClick={() => remove(item)}
                            title="Remove from wishlist"
                            aria-label={`Remove ${item.title} from wishlist`}
                            className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-rose-500 shadow-sm hover:bg-white"
                        >
                            <Trash2 size={16} />
                        </button>
                    </article>
                ))}
            </div>
        </div>
    );
}
