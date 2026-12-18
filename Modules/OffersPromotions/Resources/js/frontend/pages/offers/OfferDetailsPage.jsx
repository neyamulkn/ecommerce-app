import { BadgePercent, CalendarClock, LogIn, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import useStoreText from "@frontend/hooks/useStoreText";
import { formatDateTime } from "@frontend/utils/frontendDateTimeFormat";
import Countdown from "@module/Ecommerce/Resources/js/frontend/components/storefront/Countdown";
import FilterableProductList from "@module/Ecommerce/Resources/js/frontend/components/storefront/FilterableProductList";
import { sanitizeHtml } from "@backend/components/text-editor/utils/html";

import { offerStorefrontService } from "../../services/offerStorefrontService";

const MODE_STYLE = {
    flash: "from-rose-600 via-rose-500 to-orange-500",
    clearance: "from-amber-600 via-orange-500 to-rose-500",
    standard: "from-[var(--theme-primary,#2563eb)] via-indigo-600 to-violet-600",
};

function OfferHero({ offer, slug, loading }) {
    const t = useStoreText();
    const endsAt = useMemo(() => (offer?.ends_at ? new Date(offer.ends_at) : null), [offer?.ends_at]);
    const mode = offer?.sale_mode || "standard";

    if (!offer) {
        return <div className={`mx-4 mt-4 h-40 rounded-3xl sm:mx-5 ${loading ? "animate-pulse bg-slate-200" : ""}`} />;
    }

    return (
        <section className={`relative mx-4 mt-4 overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-lg sm:mx-5 sm:mt-6 sm:p-8 ${MODE_STYLE[mode] || MODE_STYLE.standard}`}>
            <BadgePercent className="pointer-events-none absolute -right-6 -top-6 size-40 text-white/10 sm:size-56" />
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
                {mode === "flash" ? <Zap size={13} className="fill-current" /> : <BadgePercent size={13} />}
                {mode === "flash" ? t("Flash sale") : mode === "clearance" ? t("Clearance") : t("Special offer")}
            </p>
            <h1 className="mt-3 max-w-3xl text-2xl font-black leading-tight tracking-tight sm:text-4xl">{offer.name}</h1>
            {offer.description ? (
                <div className="mt-2 max-w-2xl text-sm text-white/85 sm:text-base [&_p]:m-0" dangerouslySetInnerHTML={{ __html: sanitizeHtml(offer.description) }} />
            ) : null}
            <div className="mt-5 flex flex-wrap items-center gap-3">
                {offer.countdown && endsAt ? (
                    <Countdown target={endsAt} label={t("Ends in")} dark />
                ) : endsAt ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">
                        <CalendarClock size={14} /> {t("Ends {date}", { date: formatDateTime(offer.ends_at) })}
                    </span>
                ) : null}
                {Number(offer.minimum_purchase || 0) > 0 ? (
                    <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">{t("Minimum order applies")}</span>
                ) : null}
            </div>
            {offer.login_required ? (
                <Link to={`/login?from=${encodeURIComponent(`/offers/${slug}`)}`}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-900 active:scale-95">
                    <LogIn size={16} /> {t("Sign in to see your offer price")}
                </Link>
            ) : null}
        </section>
    );
}

export default function OfferDetailsPage() {
    const t = useStoreText();
    const { slug } = useParams();
    const [offer, setOffer] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        setOffer(null);
        setError("");
    }, [slug]);

    useEffect(() => {
        if (offer?.name) document.title = offer.name;
    }, [offer?.name]);

    // The offer and its products come in one response; the list shows the products, the hero shows the offer.
    const load = useCallback((params, config) =>
        offerStorefrontService.show(slug, params, config)
            .then(({ data }) => {
                setOffer(data.data?.offer || null);

                return { products: data.data?.products, meta: data.data?.pagination, filters: data.data?.filters };
            })
            .catch((requestError) => {
                if (requestError?.response?.status === 404) setError(t("This offer is unavailable or not available for your account."));
                throw requestError;
            }), [slug, t]);

    if (error) {
        return (
            <div className="mx-auto min-h-[60svh] max-w-xl px-4 py-16 text-center">
                <BadgePercent className="mx-auto text-slate-300" size={48} />
                <h1 className="mt-4 text-xl font-black">{error}</h1>
                <Link to="/offers" className="mt-6 inline-flex h-11 items-center rounded-xl bg-[var(--theme-primary,#2563eb)] px-5 text-sm font-bold text-white">
                    {t("See all offers")}
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 pb-10 text-slate-900 lg:pb-20">
            <div className="mx-auto max-w-[var(--theme-container,1320px)]">
                <OfferHero offer={offer} slug={slug} loading={!offer} />
            </div>
            <FilterableProductList key={slug} load={load} emptyTitle="No offer products found" showStock />
        </div>
    );
}
