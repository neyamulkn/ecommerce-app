import { AlertCircle, LoaderCircle, RefreshCw } from "lucide-react";

export function OrderTabLoading({ label }) {
    return (
        <div className="grid min-h-56 place-items-center rounded-2xl border border-slate-200 bg-white">
            <div className="text-center text-sm text-slate-500">
                <LoaderCircle className="mx-auto mb-2 size-5 animate-spin text-blue-600" />
                Loading {label}...
            </div>
        </div>
    );
}

export function OrderTabError({ message, onRetry }) {
    return (
        <div className="grid min-h-56 place-items-center rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
            <div>
                <AlertCircle className="mx-auto size-6 text-rose-600" />
                <p className="mt-2 text-sm text-rose-700">{message}</p>
                <button type="button" onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-rose-700 shadow-sm">
                    <RefreshCw className="size-4" /> Try again
                </button>
            </div>
        </div>
    );
}
