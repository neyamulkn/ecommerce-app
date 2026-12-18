import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Children, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

/** Container and spacing shared by the storefront homepage sections. */
export default function StoreSection({ children, className = "", innerClassName = "", sectionRef = null }) {
    return (
        <section ref={sectionRef} className={`py-4 lg:py-7 ${className}`}>
            <div className={`mx-auto w-full max-w-[var(--theme-container,1320px)] px-4 sm:px-5 ${innerClassName}`}>{children}</div>
        </section>
    );
}

/** Section heading: title, optional pill badge and subtitle on the left; extra content and a "view all" link on the right. */
export function StoreSectionHeading({ icon: Icon = null, title, badge, subtitle, linkText, linkUrl, stretch = false, children }) {
    return (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 lg:mb-5">
            <div className="flex min-w-0 items-center gap-3">
                {Icon ? (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-500 sm:h-11 sm:w-11"><Icon size={20} /></span>
                ) : null}
                <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-lg font-extrabold uppercase tracking-tight text-slate-950 sm:text-2xl">
                        {title}
                        {badge ? <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-rose-500">{badge}</span> : null}
                    </h2>
                    {subtitle ? <p className="mt-0.5 text-xs text-slate-500 sm:text-[13px]">{subtitle}</p> : null}
                </div>
            </div>
            <div className={`flex min-w-0 flex-wrap items-center gap-4 ${stretch ? "max-sm:w-full max-sm:justify-between" : ""}`}>
                {children}
                {linkText && linkUrl ? (
                    <Link to={linkUrl} className="inline-flex items-center gap-1 text-xs font-bold text-[var(--theme-primary,#2563eb)] hover:underline">
                        {linkText} <ArrowRight size={14} />
                    </Link>
                ) : null}
            </div>
        </div>
    );
}

/** Responsive product grid: 2 columns on phones up to `columns` on wide screens. */
export function ProductGrid({ columns = 6, children }) {
    const desktop = { 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" }[columns] || "lg:grid-cols-6";

    return <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 ${desktop}`}>{children}</div>;
}

// Literal widths so Tailwind keeps them: phones ~2.3 cards, tablets ~3.3, desktop exactly `columns` (gap 1rem).
const RAIL_ITEM = {
    4: "w-[44%] sm:w-[30%] lg:w-[calc((100%-3rem)/4)]",
    5: "w-[44%] sm:w-[30%] lg:w-[calc((100%-4rem)/5)]",
    6: "w-[44%] sm:w-[30%] lg:w-[calc((100%-5rem)/6)]",
};

/**
 * One row of products that slides. Phones and tablets swipe (no arrows, the next card peeks in);
 * desktop shows `columns` cards and, when there are more, arrows that appear on hover.
 * CSS does the layout; the only script is the arrow state.
 */
export function ProductRail({ columns = 5, children }) {
    const track = useRef(null);
    const [edges, setEdges] = useState({ start: true, end: true });
    const items = Children.toArray(children);

    const update = useCallback(() => {
        const node = track.current;
        if (!node) return;
        setEdges({ start: node.scrollLeft <= 4, end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 4 });
    }, []);

    useEffect(() => {
        const node = track.current;
        if (!node) return undefined;
        update();
        const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
        observer?.observe(node);

        return () => observer?.disconnect();
    }, [update, items.length]);

    const slide = (direction) => {
        const node = track.current;
        if (!node) return;
        // One full page of cards: the visible width plus the gap after the last card.
        const gap = parseFloat(getComputedStyle(node).columnGap) || 0;
        node.scrollBy({ left: direction * (node.clientWidth + gap), behavior: "smooth" });
    };
    const arrow = "absolute top-[38%] z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 opacity-0 shadow-lg transition hover:text-[var(--theme-primary,#2563eb)] group-hover/rail:opacity-100 focus-visible:opacity-100 lg:grid";

    return (
        <div className="group/rail relative">
            <div ref={track} onScroll={update} className="store-rail -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:gap-4 lg:px-0">
                {items.map((child, index) => <div key={child?.key ?? index} className={RAIL_ITEM[columns] || RAIL_ITEM[5]}>{child}</div>)}
            </div>
            {!edges.start ? (
                <button type="button" onClick={() => slide(-1)} aria-label="Previous products" className={`${arrow} -left-4`}><ChevronLeft size={20} /></button>
            ) : null}
            {!edges.end ? (
                <button type="button" onClick={() => slide(1)} aria-label="Next products" className={`${arrow} -right-4`}><ChevronRight size={20} /></button>
            ) : null}
        </div>
    );
}
