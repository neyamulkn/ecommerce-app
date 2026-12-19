import { useState } from "react";
import { Banknote } from "lucide-react";

import { sellerApi } from "./sellerApi";

/** Whether customers can pay this shop at the door. Read-only when the marketplace decides. */
export default function SellerCashOnDelivery({ seller, editable, onUpdated }) {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const canChange = editable && seller.can_choose_cod;

    const change = async (event) => {
        setSaving(true);
        setError("");
        try {
            const response = await sellerApi.updateProfile({ accepts_cod: event.target.checked });
            onUpdated(response.data.data);
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not save. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <label className="flex items-start gap-3">
                <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
                    <Banknote size={20} />
                </span>
                <span className="min-w-0 flex-1">
                    <strong className="block font-semibold text-slate-900">Cash on delivery</strong>
                    <span className="mt-1 block text-sm text-slate-500">
                        {canChange
                            ? "Turn it off to take only advance payment for your products. A single product can be switched off in its Shipping section."
                            : "The marketplace decides whether customers can pay your shop at the door."}
                    </span>
                </span>
                <input
                    type="checkbox"
                    checked={seller.accepts_cod !== false}
                    disabled={!canChange || saving}
                    onChange={change}
                    className="mt-1 size-5 rounded text-blue-600 disabled:opacity-60"
                />
            </label>
            {error ? (
                <p role="alert" className="mt-3 text-sm text-red-600">
                    {error}
                </p>
            ) : null}
        </section>
    );
}
