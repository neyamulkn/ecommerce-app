import { ShoppingCart, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@backend/components/ui/sheet";
import { formatCurrency } from "@/shared/utils/currencyFormat";
import BundleItemImage from "../../../components/BundleItemImage";
import BundleSelectionSummary from "./BundleSelectionSummary";

export default function BundleMobileBar({ bundle, quantities, variants, onRemove, price, regularTotal, currency, canPurchase, busy, quoting, onAdd, message, messageError, error }) {
    const [open, setOpen] = useState(false);
    const selected = Object.values(quantities).reduce((sum, value) => sum + Number(value), 0);
    const remaining = Math.max(0, bundle.required_items - selected);
    useEffect(() => {
        if (!open) return;
        const desktop = window.matchMedia("(min-width: 1280px)");
        const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
        closeOnDesktop();
        desktop.addEventListener("change", closeOnDesktop);
        return () => desktop.removeEventListener("change", closeOnDesktop);
    }, [open]);
    return (
        <Sheet open={open} onOpenChange={setOpen}>
        <aside aria-label="Mobile bundle selection" className="fixed inset-x-0 bottom-0 z-40 border-t border-emerald-100 bg-white/95 px-4 pt-3 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] backdrop-blur pb-[max(12px,env(safe-area-inset-bottom))] xl:hidden">
            <div className="mx-auto max-w-3xl">
                <div className="flex items-center justify-between gap-3 text-xs">
                    <SheetTrigger asChild><button type="button" className="py-1 font-bold text-slate-900 underline underline-offset-4">View selection · {selected} / {bundle.required_items}</button></SheetTrigger>
                    <span aria-live="polite" className="text-emerald-700">{quoting ? "Checking availability…" : remaining ? `Choose ${remaining} more` : "Selection complete"}</span>
                </div>
                <div className="my-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, selected / bundle.required_items * 100)}%` }} />
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1">
                        {(bundle.choices || []).filter((item) => quantities[item.id]).map((item) => (
                            <div key={item.id} className="relative shrink-0 rounded-lg border border-slate-200">
                                <BundleItemImage item={item} className="size-11" />
                                {quantities[item.id] > 1 && <span className="absolute bottom-0 left-0 rounded bg-white px-1 text-[10px] font-bold">×{quantities[item.id]}</span>}
                                <button type="button" onClick={() => onRemove(item.id)} aria-label={`Remove ${item.title} from mobile bundle`} className="absolute -right-1 -top-1 rounded-full bg-slate-700 p-1 text-white"><X size={12} /></button>
                            </div>
                        ))}
                        {!selected && <span className="text-xs text-slate-500">Pick your favourites</span>}
                    </div>
                    <button type="button" onClick={async () => { await onAdd(); setOpen(true); }} disabled={!canPurchase || busy} className="flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300">
                        <ShoppingCart size={17} />
                        <span>{busy ? "Please wait…" : "Add bundle"}<span className="block text-xs">{formatCurrency(price, currency)}</span></span>
                    </button>
                </div>
            </div>
        </aside>
        <SheetContent side="bottom" className="mx-auto max-h-[85dvh] max-w-2xl gap-0 rounded-t-3xl bg-white text-slate-900">
            <SheetHeader className="shrink-0 border-b border-slate-100 pr-10">
                <SheetTitle>Selected items ({selected}/{bundle.required_items})</SheetTitle>
                <SheetDescription>Review your bundle or remove an item to choose another.</SheetDescription>
            </SheetHeader>
            <div className="min-h-0 overflow-y-auto p-4">
                <BundleSelectionSummary bundle={bundle} quantities={quantities} variants={variants} onRemove={onRemove} price={price} regularTotal={regularTotal} currency={currency} quoting={quoting} />
                {remaining > 0 && <button type="button" onClick={() => setOpen(false)} className="mt-4 w-full rounded-xl border border-dashed border-blue-300 px-4 py-3 text-sm font-semibold text-blue-700">Choose {remaining} more {remaining === 1 ? "item" : "items"}</button>}
                {(error || message) && <p role={error || messageError ? "alert" : "status"} className={`mt-3 rounded-xl p-3 text-sm ${error || messageError ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{error || message}{message && !messageError && !error && <Link to="/cart" className="ml-2 font-bold underline">View cart</Link>}</p>}
            </div>
            <div className="shrink-0 border-t border-slate-100 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
                <button type="button" onClick={onAdd} disabled={!canPurchase || busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300"><ShoppingCart size={18} />{busy ? "Please wait…" : remaining ? `Select ${remaining} more to continue` : "Add bundle to cart"}</button>
            </div>
        </SheetContent>
        </Sheet>
    );
}
