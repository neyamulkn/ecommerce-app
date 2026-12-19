import { Banknote, Truck } from "lucide-react";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import useStoreText from "@frontend/hooks/useStoreText";

import useDeliveryArea from "../../hooks/useDeliveryArea";
import useShippingQuote from "../../hooks/useShippingQuote";
import { codReasonText } from "../../utils/cashOnDelivery";
import DeliveryAreaPicker from "./DeliveryAreaPicker";
import DeliveryDays from "./DeliveryDays";

/** "Deliver to [area] — $1.99, arrives in 1–2 days" on the product page. Hidden when the store has no zones. */
export default function ProductDeliveryEstimate({ payload, currency }) {
    const t = useStoreText();
    const { countries, defaultCountryId, areaId, setAreaId } = useDeliveryArea();
    const quote = useShippingQuote(countries.length ? payload : null, areaId);
    if (!countries.length) return null;

    const charge = quote?.total;

    return (
        <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 sm:mt-5 sm:p-4">
            <div className="flex min-h-6 items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                    <Truck size={18} className="shrink-0 text-blue-600" /> {t("Delivery")}
                </h2>
                {charge !== null && charge !== undefined ? (
                    <strong className={`text-sm ${Number(charge) > 0 ? "text-slate-900" : "text-emerald-600"}`}>
                        {Number(charge) > 0 ? formatCurrency(charge, currency) : t("Free delivery")}
                    </strong>
                ) : null}
            </div>
            <div className="mt-2.5">
                <DeliveryAreaPicker compact countries={countries} defaultCountryId={defaultCountryId} value={areaId} onChange={setAreaId} />
            </div>
            <p className="mt-2 text-xs text-slate-500">
                {areaId && quote
                    ? <DeliveryDays min={quote.min_days} max={quote.max_days} />
                    : t("Choose your area to see the delivery charge.")}
            </p>
            {quote?.cod ? (
                <p className="mt-2 flex items-start gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <Banknote size={16} className={`shrink-0 ${quote.cod.available ? "text-emerald-600" : "text-slate-400"}`} />
                    <span>
                        <strong className="font-semibold">{t("Cash on delivery")}</strong>{" · "}
                        {quote.cod.available ? t("Available") : codReasonText(t, quote.cod.reason, currency)}
                        {quote.cod.fee > 0 ? ` (+${formatCurrency(quote.cod.fee, currency)})` : null}
                    </span>
                </p>
            ) : null}
        </section>
    );
}
