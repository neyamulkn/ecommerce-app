import { ArrowRight } from "lucide-react";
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

/** Phones: a horizontal swipe rail of products; wide screens: a grid of `columns`. */
export function ProductRail({ columns = 6, children }) {
    const desktop = { 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" }[columns] || "lg:grid-cols-6";

    return (
        <div className={`store-rail -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:gap-4 lg:overflow-visible lg:px-0 ${desktop}`}>
            {Array.isArray(children)
                ? children.map((child, index) => <div key={child?.key ?? index} className="w-[44%] sm:w-[30%] lg:w-auto">{child}</div>)
                : children}
        </div>
    );
}
