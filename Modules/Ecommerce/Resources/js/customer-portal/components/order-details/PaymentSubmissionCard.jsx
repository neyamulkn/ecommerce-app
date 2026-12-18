import { AlertCircle, UploadCloud } from "lucide-react";
import { useState } from "react";

const humanize = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function PaymentSubmissionCard({ order, onSubmit }) {
    const submission = order.payment_submission;
    const options = order.payment_options || {};
    const canSubmit =
        submission &&
        ["awaiting_payment", "rejected"].includes(submission.status) &&
        !["paid", "refunded"].includes(order.payment_status) &&
        order.order_status !== "cancelled";
    const [values, setValues] = useState({
        payment_reference: "",
        payment_note: "",
        payment_proof: null,
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    if (!canSubmit) return null;

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
            await onSubmit(values);
        } catch (requestError) {
            setError(
                Object.values(requestError.response?.data?.errors || {})?.[0]?.[0] ||
                    requestError.response?.data?.message ||
                    "Payment details could not be submitted."
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5 shadow-sm">
            <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-600 text-white">
                    <UploadCloud size={18} />
                </span>
                <div>
                    <h3 className="font-bold text-slate-900">
                        {submission.status === "rejected"
                            ? "Resubmit payment details"
                            : "Submit payment details"}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600">
                        {options.instructions ||
                            "Share your payment details so our team can verify the payment."}
                    </p>
                </div>
            </div>
            {submission.status === "rejected" && submission.review_reason && (
                <div className="mt-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    <span>
                        <strong>Previous submission:</strong> {submission.review_reason}
                    </span>
                </div>
            )}
            <form onSubmit={submit} className="mt-5 space-y-4">
                <label className="block text-sm font-semibold text-slate-700">
                    Payment reference{" "}
                    {options.requires_reference && <span className="text-rose-500">*</span>}
                    <input
                        value={values.payment_reference}
                        onChange={(event) =>
                            setValues((current) => ({
                                ...current,
                                payment_reference: event.target.value,
                            }))
                        }
                        required={options.requires_reference}
                        placeholder="Transaction or reference number"
                        className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 outline-none focus:border-blue-500"
                    />
                </label>
                {options.allows_proof && (
                    <label className="block text-sm font-semibold text-slate-700">
                        Payment proof
                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            onChange={(event) =>
                                setValues((current) => ({
                                    ...current,
                                    payment_proof: event.target.files?.[0] || null,
                                }))
                            }
                            className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white p-2 text-sm"
                        />
                    </label>
                )}
                <label className="block text-sm font-semibold text-slate-700">
                    Note <span className="font-normal text-slate-400">(optional)</span>
                    <textarea
                        rows={3}
                        value={values.payment_note}
                        onChange={(event) =>
                            setValues((current) => ({
                                ...current,
                                payment_note: event.target.value,
                            }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 outline-none focus:border-blue-500"
                    />
                </label>
                {error && <p className="text-sm font-medium text-rose-600">{error}</p>}
                <button
                    disabled={saving}
                    className="h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                    {saving
                        ? "Submitting..."
                        : submission.status === "rejected"
                          ? "Resubmit for verification"
                          : "Submit for verification"}
                </button>
            </form>
            <p className="mt-3 text-center text-xs text-slate-500">
                Current status: {humanize(submission.status)}
            </p>
        </section>
    );
}
