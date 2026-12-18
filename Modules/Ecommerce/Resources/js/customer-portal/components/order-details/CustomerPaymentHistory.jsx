import { Download, ReceiptText } from "lucide-react";
import { useState } from "react";

import { formatCurrency } from "@/shared/utils/currencyFormat";

import { customerOrderService } from "../../services/customerOrderService";

const humanize = (value) =>
    String(value || "Not available")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

const money = (value, currency) => formatCurrency(value, currency);

export default function CustomerPaymentHistory({ order }) {
    const payments = order.invoice?.payments || [];
    const [downloadingId, setDownloadingId] = useState(null);
    const [error, setError] = useState("");

    if (!payments.length) return null;

    const download = async (payment) => {
        setDownloadingId(payment.id);
        setError("");
        try {
            await customerOrderService.downloadPaymentReceipt(
                order.id,
                payment.id,
                payment.payment_no
            );
        } catch {
            setError("The receipt could not be downloaded. Please try again.");
        } finally {
            setDownloadingId(null);
        }
    };

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 font-bold text-slate-900">
                <ReceiptText size={19} className="text-blue-600" /> Payment history
            </h3>
            <div className="mt-4 divide-y divide-slate-100">
                {payments.map((payment) => (
                    <article key={payment.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="font-semibold text-slate-900">{payment.payment_no}</p>
                                <p className="mt-1 text-xs text-slate-500">
                                    {humanize(payment.method)} · {humanize(payment.status)}
                                </p>
                            </div>
                            <p className={`shrink-0 font-bold ${payment.direction === "debit" ? "text-rose-600" : "text-slate-900"}`}>
                                {payment.direction === "debit" ? "−" : ""}
                                {money(payment.amount, payment.currency || order.currency)}
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={downloadingId === payment.id}
                            onClick={() => download(payment)}
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline disabled:opacity-50"
                        >
                            <Download size={14} />
                            {downloadingId === payment.id ? "Preparing receipt..." : "Download receipt"}
                        </button>
                    </article>
                ))}
            </div>
            {error ? <p className="mt-3 text-xs font-semibold text-rose-600">{error}</p> : null}
        </section>
    );
}
