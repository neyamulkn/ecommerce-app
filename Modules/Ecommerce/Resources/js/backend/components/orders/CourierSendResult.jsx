import { X } from "lucide-react";

/** The orders a bulk send could not book, with the reason of each. */
export default function CourierSendResult({ failed, onClose }) {
    if (!failed.length) return null;

    return (
        <section role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold">These orders were not sent</h2>
                <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1 hover:bg-amber-100">
                    <X className="size-4" />
                </button>
            </div>
            <ul className="mt-2 space-y-1">
                {failed.map(({ order, reason }) => (
                    <li key={order}>
                        <strong>{order}</strong>: {reason}
                    </li>
                ))}
            </ul>
        </section>
    );
}
