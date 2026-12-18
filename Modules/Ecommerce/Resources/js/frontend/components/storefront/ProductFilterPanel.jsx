import { ChevronDown, SlidersHorizontal, Star, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import useStoreText from "@frontend/hooks/useStoreText";
import { formatCurrency } from "@/shared/utils/currencyFormat";

const DISCOUNTS = [10, 25, 50, 70];
const RATINGS = [4, 3];
const COLLAPSED_COUNT = 6;

/** "a,b" → ["a", "b"]. */
export const listParam = (params, name) => (params.get(name) || "").split(",").filter(Boolean);

// 1, 2 or 5 × 10ⁿ: friendly price steps whatever the currency.
const niceStep = (value) => {
    if (value <= 0) return 0;
    const power = 10 ** Math.floor(Math.log10(value));
    const unit = value / power;

    return (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10) * power;
};

/** Categories in tree order, each with its depth, so sub-categories show indented under their parent. */
const categoryTree = (categories) => {
    const ids = new Set(categories.map((category) => category.id));
    const children = (parentId) =>
        categories.filter((category) => (parentId === null ? !ids.has(category.parent_id) : category.parent_id === parentId));
    const walk = (parentId, depth) => children(parentId).flatMap((category) => [{ ...category, depth }, ...walk(category.id, depth + 1)]);

    return walk(null, 0);
};

function Section({ title, children, defaultOpen = true }) {
    return (
        <details open={defaultOpen} className="group border-b border-slate-100 py-4 last:border-b-0">
            <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-extrabold uppercase tracking-wider text-slate-500 [&::-webkit-details-marker]:hidden">
                {title}
                <ChevronDown size={16} className="transition group-open:rotate-180" />
            </summary>
            <div className="mt-3 space-y-1">{children}</div>
        </details>
    );
}

function Option({ type = "checkbox", checked, onChange, children, indent = 0 }) {
    return (
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-sm text-slate-700 hover:bg-slate-50" style={indent ? { paddingLeft: `${0.375 + indent * 1}rem` } : undefined}>
            <input type={type} checked={checked} onChange={onChange}
                className={`size-4 shrink-0 border-slate-300 text-[var(--theme-primary,#2563eb)] focus:ring-[var(--theme-primary,#2563eb)] ${type === "radio" ? "rounded-full" : "rounded"}`} />
            <span className="min-w-0 flex-1 truncate">{children}</span>
        </label>
    );
}

function CheckList({ items, selected, onToggle }) {
    const t = useStoreText();
    const [expanded, setExpanded] = useState(false);
    const visible = expanded ? items : items.slice(0, COLLAPSED_COUNT);

    return (
        <>
            {visible.map((item) => (
                <Option key={item.value} checked={selected.includes(item.value)} onChange={() => onToggle(item.value)} indent={item.depth || 0}>
                    {item.label}
                </Option>
            ))}
            {items.length > COLLAPSED_COUNT ? (
                <button type="button" onClick={() => setExpanded((value) => !value)} className="px-1.5 pt-1 text-xs font-bold text-[var(--theme-primary,#2563eb)]">
                    {expanded ? t("Show less") : t("Show all ({count})", { count: items.length })}
                </button>
            ) : null}
        </>
    );
}

function PriceFilter({ range, params, currency, onChange }) {
    const t = useStoreText();
    const [draft, setDraft] = useState({ min: params.get("min_price") || "", max: params.get("max_price") || "" });
    const step = niceStep(Number(range?.max || 0) / 4);

    useEffect(() => {
        setDraft({ min: params.get("min_price") || "", max: params.get("max_price") || "" });
    }, [params]);

    const presets = step > 0
        ? [[null, step], [step, step * 2], [step * 2, step * 4], [step * 4, null]]
        : [];
    const presetLabel = ([min, max]) =>
        min === null ? t("Under {amount}", { amount: formatCurrency(max, currency) })
            : max === null ? t("{amount} & above", { amount: formatCurrency(min, currency) })
                : `${formatCurrency(min, currency)} – ${formatCurrency(max, currency)}`;
    const isActive = ([min, max]) => (params.get("min_price") || "") === (min === null ? "" : String(min))
        && (params.get("max_price") || "") === (max === null ? "" : String(max));

    return (
        <>
            <div className="flex flex-wrap gap-1.5">
                {presets.map((preset) => (
                    <button key={preset.join("-")} type="button"
                        onClick={() => onChange(isActive(preset) ? { min_price: "", max_price: "" } : { min_price: preset[0] ?? "", max_price: preset[1] ?? "" })}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${isActive(preset) ? "border-[var(--theme-primary,#2563eb)] bg-[var(--theme-primary,#2563eb)] text-white" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}>
                        {presetLabel(preset)}
                    </button>
                ))}
            </div>
            <form className="flex items-center gap-2 pt-2" onSubmit={(event) => { event.preventDefault(); onChange({ min_price: draft.min, max_price: draft.max }); }}>
                {["min", "max"].map((key) => (
                    <input key={key} type="number" inputMode="decimal" min="0" value={draft[key]}
                        onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
                        placeholder={key === "min" ? t("Min") : t("Max")} aria-label={key === "min" ? t("Minimum price") : t("Maximum price")}
                        className="h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-base outline-none focus:border-[var(--theme-primary,#2563eb)] sm:text-sm" />
                ))}
                <button type="submit" className="h-10 shrink-0 rounded-lg bg-slate-900 px-3 text-sm font-bold text-white active:scale-95">{t("Go")}</button>
            </form>
        </>
    );
}

/**
 * Product filters in one markup: a sticky sidebar on desktop, a panel that slides in from the left on phones and
 * tablets. Every change goes straight to the URL, so the list behind updates while the visitor picks.
 *
 * `options` is the API's `filters` ({ categories, brands, price }); `onChange({ name: value })` sets URL params.
 */
export default function ProductFilterPanel({ options, params, currency, total, open, onClose, onChange, onReset, activeCount = 0 }) {
    const t = useStoreText();
    const categories = useMemo(
        () => categoryTree(options?.categories || []).map((category) => ({ value: category.slug, label: category.name, depth: category.depth })),
        [options?.categories]
    );
    const brands = useMemo(() => (options?.brands || []).map((brand) => ({ value: brand, label: brand })), [options?.brands]);
    const toggle = (name, value) => {
        const current = listParam(params, name);
        onChange({ [name]: (current.includes(value) ? current.filter((item) => item !== value) : [...current, value]).join(",") });
    };

    // On phones the panel covers the page: lock scrolling behind it and close with Escape.
    useEffect(() => {
        if (!open) return undefined;
        const close = (event) => event.key === "Escape" && onClose();
        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", close);
        return () => {
            document.body.style.overflow = "";
            window.removeEventListener("keydown", close);
        };
    }, [open, onClose]);

    return (
        <div className={`${open ? "max-lg:fixed" : "max-lg:hidden"} max-lg:inset-0 max-lg:z-[80] lg:sticky lg:top-40 lg:z-10 lg:self-start`}
            role={open ? "dialog" : undefined} aria-modal={open || undefined} aria-label={t("Filters")}>
            <button type="button" aria-label={t("Close")} onClick={onClose} className="absolute inset-0 bg-slate-950/50 animate-in fade-in duration-200 lg:hidden" />
            <aside className="flex flex-col bg-white max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:w-[86%] max-lg:max-w-sm max-lg:shadow-2xl max-lg:animate-in max-lg:slide-in-from-left max-lg:duration-300 lg:max-h-[calc(100vh-11rem)] lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-sm">
                <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
                    <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                        <SlidersHorizontal size={17} className="text-[var(--theme-primary,#2563eb)]" /> {t("Filters")}
                        {activeCount ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--theme-primary,#2563eb)] px-1 text-[11px] text-white">{activeCount}</span> : null}
                    </h2>
                    <div className="flex items-center gap-1">
                        {activeCount ? (
                            <button type="button" onClick={onReset} className="rounded-lg px-2 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50">{t("Reset all")}</button>
                        ) : null}
                        <button type="button" onClick={onClose} aria-label={t("Close")} className="grid size-9 place-items-center rounded-full bg-slate-100 text-slate-600 lg:hidden">
                            <X size={18} />
                        </button>
                    </div>
                </header>

                <div className="flex-1 overflow-y-auto overscroll-contain px-4">
                    <Section title={t("Availability")}>
                        <Option checked={params.get("in_stock") === "1"} onChange={() => onChange({ in_stock: params.get("in_stock") === "1" ? "" : "1" })}>
                            {t("In stock only")}
                        </Option>
                        <Option checked={params.get("on_sale") === "1"} onChange={() => onChange({ on_sale: params.get("on_sale") === "1" ? "" : "1" })}>
                            {t("On sale")}
                        </Option>
                    </Section>

                    <Section title={t("Discount")}>
                        {DISCOUNTS.map((percent) => (
                            <Option key={percent} type="radio" checked={params.get("min_discount") === String(percent)}
                                onChange={() => onChange({ min_discount: String(percent) })}>
                                {t("{percent}% off or more", { percent })}
                            </Option>
                        ))}
                        {params.get("min_discount") ? (
                            <button type="button" onClick={() => onChange({ min_discount: "" })} className="px-1.5 pt-1 text-xs font-bold text-slate-500 hover:text-slate-900">{t("Any discount")}</button>
                        ) : null}
                    </Section>

                    {Number(options?.price?.max || 0) > 0 ? (
                        <Section title={t("Price")}>
                            <PriceFilter range={options.price} params={params} currency={currency} onChange={onChange} />
                        </Section>
                    ) : null}

                    {categories.length ? (
                        <Section title={t("Categories")}>
                            <CheckList items={categories} selected={listParam(params, "category")} onToggle={(value) => toggle("category", value)} />
                        </Section>
                    ) : null}

                    {brands.length ? (
                        <Section title={t("Brands")}>
                            <CheckList items={brands} selected={listParam(params, "brand")} onToggle={(value) => toggle("brand", value)} />
                        </Section>
                    ) : null}

                    <Section title={t("Customer rating")}>
                        {RATINGS.map((rating) => (
                            <Option key={rating} type="radio" checked={params.get("min_rating") === String(rating)}
                                onChange={() => onChange({ min_rating: params.get("min_rating") === String(rating) ? "" : String(rating) })}>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="flex">
                                        {[1, 2, 3, 4, 5].map((value) => (
                                            <Star key={value} size={14} className={value <= rating ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"} />
                                        ))}
                                    </span>
                                    {t("& up")}
                                </span>
                            </Option>
                        ))}
                    </Section>
                </div>

                {/* Phones: one clear way back to the results. */}
                <footer className="border-t border-slate-100 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:hidden">
                    <button type="button" onClick={onClose} className="h-12 w-full rounded-xl bg-[var(--theme-primary,#2563eb)] text-sm font-bold text-white active:scale-[0.98]">
                        {t("Show {count} results", { count: total })}
                    </button>
                </footer>
            </aside>
        </div>
    );
}
