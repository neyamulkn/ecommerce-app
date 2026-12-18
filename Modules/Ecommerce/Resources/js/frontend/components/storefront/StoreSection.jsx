import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

/** Container and spacing shared by the storefront homepage sections. */
export default function StoreSection({ children, className = "", innerClassName = "" }) {
    return (
        <section className={`py-5 lg:py-7 ${className}`}>
            <div className={`mx-auto w-full max-w-[var(--theme-container,1320px)] px-4 sm:px-5 ${innerClassName}`}>{children}</div>
        </section>
    );
}

/** Section heading: title, optional pill badge and subtitle on the left; extra content and a "view all" link on the right. */
export function StoreSectionHeading({ icon: Icon = null, title, badge, subtitle, linkText, linkUrl, children }) {
    return (
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
                {Icon ? (
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-500"><Icon size={22} /></span>
                ) : null}
                <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-xl font-extrabold uppercase tracking-tight text-slate-950 sm:text-2xl">
                        {title}
                        {badge ? <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-rose-500">{badge}</span> : null}
                    </h2>
                    {subtitle ? <p className="mt-0.5 text-xs text-slate-500 sm:text-[13px]">{subtitle}</p> : null}
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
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

    return <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 ${desktop}`}>{children}</div>;
}
