import { CreditCard } from "lucide-react";
import { Link } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";

/** Shown while an order can be paid through a gateway: not paid yet, or only the advance is missing. */
export default function PayOnlineCard({ order }) {
    const online = order.payment_options?.online;

    if (!online) return null;

    return (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5 shadow-sm">
            <h3 className="font-bold text-slate-900">Pay online</h3>
            <p className="mt-1 text-xs leading-5 text-slate-600">
                We start preparing your order as soon as the payment is confirmed.
            </p>
            <Link
                to={online.path}
                className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 font-bold text-white hover:bg-blue-700"
            >
                <CreditCard size={18} /> Pay {formatCurrency(online.amount, order.currency)}
            </Link>
        </section>
    );
}
