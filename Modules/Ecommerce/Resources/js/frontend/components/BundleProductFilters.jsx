import { SlidersHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger, SheetClose } from "@backend/components/ui/sheet";
import { defaultBundleFilters } from "./bundleProductFilterHelpers";
import { resolveCurrencyFormat } from "@/shared/utils/currencyFormat";

export default function BundleProductFilters({ choices, filters, onChange, count, shownCount = count, currency }) {
    const currencyCode = resolveCurrencyFormat(currency).code;
    const categories = [...new Map(choices.flatMap((choice) => choice.categories || []).map((category) => [String(category.id), category])).values()];
    const brands = [...new Set(choices.map((choice) => choice.brand).filter(Boolean))].sort();
    const active = [filters.category, filters.brand, filters.minimum !== "" || filters.maximum !== "", filters.inStock, filters.selectedOnly, filters.sort !== "bundle"].filter(Boolean).length;
    const update = (key, value) => onChange({ ...filters, [key]: value });
    const reset = () => onChange({ ...defaultBundleFilters });
    const invalidRange = filters.minimum !== "" && filters.maximum !== "" && Number(filters.minimum) > Number(filters.maximum);
    return (
        <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2">
                <input aria-label="Search bundle products" value={filters.search} onChange={(event) => update("search", event.target.value)} placeholder="Search name or SKU…" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" />
                <Sheet>
                    <SheetTrigger asChild><button type="button" aria-label="Open bundle filters" className="relative flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold"><SlidersHorizontal size={18} /><span className="hidden sm:inline">Filters</span>{active > 0 && <span className="rounded-full bg-blue-600 px-1.5 text-xs text-white">{active}</span>}</button></SheetTrigger>
                    <SheetContent side="bottom" className="mx-auto max-h-[90dvh] max-w-xl gap-0 rounded-t-3xl bg-white text-slate-900">
                        <SheetHeader className="pr-10"><SheetTitle>Filter bundle products</SheetTitle><SheetDescription>Filters only change the products shown, not your bundle selection.</SheetDescription></SheetHeader>
                        <div className="min-h-0 space-y-4 overflow-y-auto px-4 pb-4">
                            {categories.length > 0 && <label className="grid gap-2 text-sm font-semibold">Category<select aria-label="Bundle category" value={filters.category} onChange={(event) => update("category", event.target.value)} className="rounded-xl border bg-white p-3"><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}
                            {brands.length > 0 && <label className="grid gap-2 text-sm font-semibold">Brand<select aria-label="Bundle brand" value={filters.brand} onChange={(event) => update("brand", event.target.value)} className="rounded-xl border bg-white p-3"><option value="">All brands</option>{brands.map((brand) => <option key={brand}>{brand}</option>)}</select></label>}
                            <fieldset><legend className="mb-2 text-sm font-semibold">Component price ({currencyCode})</legend><div className="grid grid-cols-2 gap-3"><input type="number" min="0" step="0.01" aria-label="Minimum component price" placeholder="Min price" value={filters.minimum} onChange={(event) => update("minimum", event.target.value)} className="min-w-0 rounded-xl border p-3" /><input type="number" min="0" step="0.01" aria-label="Maximum component price" placeholder="Max price" value={filters.maximum} onChange={(event) => update("maximum", event.target.value)} className="min-w-0 rounded-xl border p-3" /></div><p className="mt-2 text-xs text-slate-500">Based on the displayed “From” price; the bundle price stays unchanged.</p>{invalidRange && <p role="alert" className="mt-2 text-xs text-red-600">Minimum price must not exceed maximum price.</p>}</fieldset>
                            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={filters.inStock} onChange={(event) => update("inStock", event.target.checked)} className="size-5 accent-blue-600" />In stock only</label>
                            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={filters.selectedOnly} onChange={(event) => update("selectedOnly", event.target.checked)} className="size-5 accent-blue-600" />Selected products only</label>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t p-4 pb-[max(16px,env(safe-area-inset-bottom))]"><button type="button" onClick={reset} className="px-2 py-3 text-sm font-semibold text-slate-600">Clear all</button><SheetClose asChild><button type="button" disabled={invalidRange} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-40">Show {count} products</button></SheetClose></div>
                    </SheetContent>
                </Sheet>
            </div>
            {categories.length > 0 && <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Bundle categories">{[{ id: "", name: "All" }, ...categories].map((category) => <button key={category.id} type="button" aria-pressed={filters.category === String(category.id)} onClick={() => update("category", String(category.id))} className={`shrink-0 rounded-full border px-3 py-2 text-xs font-semibold ${filters.category === String(category.id) ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{category.name}</button>)}</div>}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500" aria-live="polite">Showing {shownCount} of {count} products</p>
                <select aria-label="Sort bundle products" value={filters.sort} onChange={(event) => update("sort", event.target.value)} className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs"><option value="bundle">Bundle order</option><option value="price_low">Price: low to high</option><option value="price_high">Price: high to low</option><option value="name">Name: A–Z</option></select>
            </div>
            {(active > 0 || filters.search) && <button type="button" onClick={reset} className="text-xs font-semibold text-blue-700 underline">Clear filters</button>}
        </div>
    );
}
