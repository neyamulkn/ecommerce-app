import { ChevronRight, LayoutGrid, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { storeIcon } from "@frontend/components/storefront/storeIcons";
import useStoreText from "@frontend/hooks/useStoreText";

const categoryUrl = (slug) => `/products?category=${encodeURIComponent(slug)}`;

/**
 * Full-height bottom sheet with the store's categories, like a shopping app's "Categories" tab: departments on
 * the left, the chosen department's sub-categories on the right.
 */
export default function CategorySheet({ open, onClose, categories }) {
    const t = useStoreText();
    const [activeId, setActiveId] = useState(null);
    const active = categories.find((category) => category.id === activeId) || categories[0];

    useEffect(() => {
        if (!open) return undefined;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (event) => event.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);

        return () => {
            document.body.style.overflow = previous;
            window.removeEventListener("keydown", onKey);
        };
    }, [open, onClose]);

    if (!open) return null;
    const ActiveIcon = storeIcon(active?.icon);

    return (
        <div className="fixed inset-0 z-[80] lg:hidden" role="dialog" aria-modal="true" aria-label={t("Categories")}>
            <button type="button" aria-label={t("Close")} onClick={onClose} className="absolute inset-0 bg-slate-950/50 animate-in fade-in duration-200" />
            <div className="absolute inset-x-0 bottom-0 flex h-[86svh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-in slide-in-from-bottom duration-300">
                <div className="flex items-center justify-between px-5 pb-3 pt-2">
                    <span className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-200" />
                    <h2 className="mt-3 text-lg font-extrabold text-slate-950">{t("Categories")}</h2>
                    <button type="button" onClick={onClose} aria-label={t("Close")} className="mt-3 grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 active:scale-95">
                        <X size={18} />
                    </button>
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-[104px_minmax(0,1fr)] border-t border-slate-100">
                    <nav className="overflow-y-auto overscroll-contain bg-slate-50 pb-[env(safe-area-inset-bottom)]" aria-label={t("Departments")}>
                        {categories.map((category) => {
                            const Icon = storeIcon(category.icon);
                            const selected = category.id === active?.id;

                            return (
                                <button key={category.id} type="button" onClick={() => setActiveId(category.id)} aria-current={selected}
                                    className={`relative flex w-full flex-col items-center gap-1.5 px-2 py-3.5 text-center text-[11px] font-semibold leading-tight transition ${selected ? "bg-white text-[var(--theme-primary,#2563eb)]" : "text-slate-600"}`}>
                                    {selected ? <span className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-[var(--theme-primary,#2563eb)]" /> : null}
                                    <Icon size={20} />
                                    {category.name}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                        {active ? (
                            <>
                                <Link to={categoryUrl(active.slug)} onClick={onClose}
                                    className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-indigo-600 to-[var(--theme-primary,#2563eb)] p-4 text-white active:scale-[0.98]">
                                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15"><ActiveIcon size={22} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-extrabold">{active.name}</span>
                                        <span className="block text-[11px] text-white/75">{t("Shop all")}</span>
                                    </span>
                                    <ChevronRight size={18} />
                                </Link>
                                {active.children.length ? (
                                    <div className="mt-4 grid grid-cols-3 gap-2.5">
                                        {active.children.map((child) => {
                                            const ChildIcon = storeIcon(child.icon || active.icon);

                                            return (
                                                <Link key={child.id} to={categoryUrl(child.slug)} onClick={onClose}
                                                    className="flex flex-col items-center gap-2 rounded-2xl border border-slate-100 p-2.5 text-center text-[11px] font-semibold leading-tight text-slate-700 active:scale-95">
                                                    <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-50 text-[var(--theme-primary,#2563eb)]"><ChildIcon size={20} /></span>
                                                    {child.name}
                                                </Link>
                                            );
                                        })}
                                    </div>
                                ) : null}
                            </>
                        ) : null}
                        <Link to="/products" onClick={onClose}
                            className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 active:scale-[0.98]">
                            <LayoutGrid size={15} /> {t("View all products")}
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
