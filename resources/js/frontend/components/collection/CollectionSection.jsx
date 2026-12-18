import { ArrowRight, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router-dom";

import "./CollectionSection.css";

const clamp = (value, min, max, fallback) =>
    Math.max(min, Math.min(Number(value) || fallback, max));

export default function CollectionSection({
    data = {},
    settings = {},
    items = [],
    loading = false,
    error = "",
    onRetry,
    icon: Icon,
    renderItem,
    emptyBehavior = "hide",
}) {
    const trackRef = useRef(null);
    const columns = settings.columnsByDevice || {};
    const gaps = settings.cardGapByDevice || {};
    const padding = settings.sectionPaddingByDevice || {};
    const carousel = settings.displayMode !== "grid";
    const showArrows = carousel && settings.showSliderArrows !== false;
    const align = settings.headingAlignment === "left" ? "left" : "center";
    const buttonText = String(data.buttonText || "").trim();
    const buttonLink = String(data.buttonLink || "").trim();

    if (!loading && !error && !items.length && emptyBehavior === "hide") return null;

    const styles = {
        "--collection-columns-desktop": clamp(columns.desktop, 1, 6, 4),
        "--collection-columns-tablet": clamp(columns.tablet, 1, 4, 2),
        "--collection-columns-mobile": clamp(columns.mobile, 1, 2, 1),
        "--collection-gap-desktop": `${clamp(gaps.desktop, 0, 48, 20)}px`,
        "--collection-gap-tablet": `${clamp(gaps.tablet, 0, 48, 16)}px`,
        "--collection-gap-mobile": `${clamp(gaps.mobile, 0, 48, 12)}px`,
        "--collection-padding-top-desktop": `${clamp(padding.desktop?.top, 0, 140, 56)}px`,
        "--collection-padding-bottom-desktop": `${clamp(padding.desktop?.bottom, 0, 140, 56)}px`,
        "--collection-padding-top-tablet": `${clamp(padding.tablet?.top, 0, 140, 48)}px`,
        "--collection-padding-bottom-tablet": `${clamp(padding.tablet?.bottom, 0, 140, 48)}px`,
        "--collection-padding-top-mobile": `${clamp(padding.mobile?.top, 0, 140, 40)}px`,
        "--collection-padding-bottom-mobile": `${clamp(padding.mobile?.bottom, 0, 140, 40)}px`,
    };
    const move = (direction) =>
        trackRef.current?.scrollBy({
            left: direction * Math.max(280, trackRef.current.clientWidth * 0.82),
            behavior: "smooth",
        });

    return (
        <section className="storefront-collection bg-slate-50" style={styles}>
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                {data.eyebrow || data.title || data.subtitle ? (
                    <header
                        className={`mb-8 max-w-3xl ${align === "center" ? "mx-auto text-center" : "text-left"}`}
                    >
                        {data.eyebrow ? (
                            <p
                                className={`flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-blue-600 ${align === "center" ? "justify-center" : ""}`}
                            >
                                {Icon ? <Icon size={17} /> : null}
                                {data.eyebrow}
                            </p>
                        ) : null}
                        {data.title ? (
                            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-900">
                                {data.title}
                            </h2>
                        ) : null}
                        {data.subtitle ? (
                            <p className="mt-3 text-slate-600">{data.subtitle}</p>
                        ) : null}
                    </header>
                ) : null}

                {error ? (
                    <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center text-rose-700">
                        <p>{error}</p>
                        {onRetry ? (
                            <button
                                type="button"
                                onClick={onRetry}
                                className="mx-auto mt-3 inline-flex items-center gap-2 font-bold text-blue-600"
                            >
                                <RefreshCw size={16} /> Retry
                            </button>
                        ) : null}
                    </div>
                ) : (
                    <div className="relative">
                        <div
                            ref={trackRef}
                            className={`storefront-collection__items${carousel ? " is-carousel" : ""}`}
                            aria-live="polite"
                        >
                            {loading
                                ? Array.from(
                                      { length: clamp(columns.desktop, 1, 6, 4) * 2 },
                                      (_, index) => (
                                          <div
                                              className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white"
                                              key={index}
                                          >
                                              <div className="h-40 rounded-t-2xl bg-slate-200" />
                                          </div>
                                      )
                                  )
                                : items.map(renderItem)}
                        </div>
                        {showArrows &&
                        !loading &&
                        items.length > clamp(columns.desktop, 1, 6, 4) ? (
                            <div className="mt-5 flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => move(-1)}
                                    aria-label="Previous items"
                                    className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                                >
                                    <ChevronLeft size={20} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => move(1)}
                                    aria-label="Next items"
                                    className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                                >
                                    <ChevronRight size={20} />
                                </button>
                            </div>
                        ) : null}
                    </div>
                )}

                {!loading && !error && buttonText && buttonLink ? (
                    <div className="mt-8 text-center">
                        <Link
                            to={buttonLink}
                            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700"
                        >
                            {buttonText}
                            <ArrowRight size={17} />
                        </Link>
                    </div>
                ) : null}
            </div>
        </section>
    );
}
