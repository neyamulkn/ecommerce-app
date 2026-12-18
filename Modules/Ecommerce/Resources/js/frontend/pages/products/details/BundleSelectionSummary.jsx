import { X } from "lucide-react";
import { formatCurrency } from "@/shared/utils/currencyFormat";
import { formatVariant } from "../../../../formatVariant";
import BundleItemImage from "../../../components/BundleItemImage";

export default function BundleSelectionSummary({ bundle, quantities, variants, onRemove, price, regularTotal, currency, quoting }) {
    const selected = Object.values(quantities).reduce((sum, value) => sum + Number(value), 0);
    const complete = selected === bundle.required_items;
    return (
        <section aria-label="Your bundle selection">
            <div className="flex justify-between text-sm font-bold">
                <h2>Your bundle</h2><span aria-live="polite">{selected} / {bundle.required_items} items</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Bundle selection" aria-valuemin={0} aria-valuemax={bundle.required_items} aria-valuenow={selected}>
                <div className={`h-full transition-all ${complete ? "bg-emerald-500" : "bg-blue-500"}`} style={{ width: `${Math.min(100, selected / bundle.required_items * 100)}%` }} />
            </div>
            <div className="my-4 max-h-[28dvh] overflow-y-auto overscroll-contain divide-y divide-slate-100 pr-1">
                {(bundle.choices || []).filter((item) => quantities[item.id]).map((item) => {
                    const variant = item.variants?.find((option) => Number(option.id) === Number(variants[item.id]));
                    return <div key={item.id} className="flex items-center gap-3 py-3">
                        <BundleItemImage item={item} />
                        <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{item.title} × {quantities[item.id]}</p><p className="mt-1 text-xs text-slate-500">{formatVariant(variant?.combination || item.variant)}</p></div>
                        <button type="button" onClick={() => onRemove(item.id)} aria-label={`Remove all ${item.title} from bundle`} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><X size={16} /></button>
                    </div>;
                })}
                {!selected && <p className="py-4 text-sm text-slate-500">Choose products to build your bundle.</p>}
            </div>
            <div className="rounded-xl bg-emerald-50 p-4">
                <p className="text-xs font-semibold text-emerald-800">Bundle price</p>
                <strong className="mt-1 block text-2xl text-emerald-900">{formatCurrency(price, currency)}</strong>
                {complete && !quoting && regularTotal > price && <p className="mt-1 text-xs text-emerald-700">You save {formatCurrency(regularTotal - price, currency)}</p>}
            </div>
            <p className="mt-3 text-xs text-slate-500" aria-live="polite">{quoting ? "Checking price and availability…" : complete ? "Your selection is ready." : `Choose ${bundle.required_items - selected} more items to continue.`}</p>
        </section>
    );
}
