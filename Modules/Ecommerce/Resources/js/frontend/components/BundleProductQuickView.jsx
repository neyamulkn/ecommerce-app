import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@backend/components/ui/dialog";
import { formatCurrency } from "@/shared/utils/currencyFormat";
import { formatVariant } from "../../formatVariant";
import BundleItemImage from "./BundleItemImage";

export default function BundleProductQuickView({ choice, variantId, quantity, remaining, currency, onClose, onConfirm }) {
    const [selectedVariant, setSelectedVariant] = useState(variantId || choice.variant_id || "");
    const opener = useRef(document.activeElement);
    const chooseVariant = choice.variant_policy === "customer_choice" && choice.variants?.length > 0;
    const variant = choice.variants?.find((item) => Number(item.id) === Number(selectedVariant));
    const stockLimited = choice.manage_stock && !choice.allow_backorders;
    const available = !stockLimited || Number(variant?.stock ?? choice.available_quantity) >= Math.max(1, quantity);
    const canAdd = available && (!chooseVariant || Boolean(variant)) && (quantity > 0 || remaining > 0);
    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent onCloseAutoFocus={(event) => { event.preventDefault(); if (opener.current?.isConnected) opener.current.focus(); }} className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white text-slate-900">
                <DialogTitle className="pr-7 leading-6">{choice.title}</DialogTitle>
                <DialogDescription>Review this product before adding it to your bundle.</DialogDescription>
                <BundleItemImage item={choice} className="aspect-[4/3] w-full" />
                <p className="text-lg font-bold">From {formatCurrency(choice.unit_price, currency)}</p>
                {chooseVariant ? <label className="grid gap-2 text-sm font-semibold">Size / Colour
                    <select aria-label={`${choice.title} quick view variant`} value={selectedVariant} onChange={(event) => setSelectedVariant(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3">
                        {choice.variants.map((item) => <option key={item.id} value={item.id} disabled={stockLimited && Number(item.stock) < Math.max(1, quantity)}>{formatVariant(item.combination) || item.sku}{stockLimited && !Number(item.stock) ? " — Out of stock" : ""}</option>)}
                    </select>
                </label> : <p className="text-sm text-slate-500">{formatVariant(choice.variant)}</p>}
                {!available && <p className="text-sm text-red-600">This selection does not have enough stock.</p>}
                {!quantity && remaining === 0 && <p className="text-sm text-slate-500">Your bundle is full. Remove an item to choose this product.</p>}
                <button type="button" disabled={!canAdd} onClick={() => { onConfirm(selectedVariant); onClose(); }} className="min-h-12 rounded-xl bg-blue-600 px-4 font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300">{quantity ? "Update selection" : "Add to Bundle"}</button>
                {choice.slug && <Link to={`/products/${choice.slug}`} className="text-center text-sm font-semibold text-blue-700 underline">Open product page</Link>}
            </DialogContent>
        </Dialog>
    );
}
