import { LoaderCircle } from "lucide-react";

export default function SupportTicketEarlierMessages({ hasPrevious, loading, onLoad }) {
    if (!hasPrevious) return null;

    return (
        <div className="mb-4 flex justify-center">
            <button
                type="button"
                disabled={loading}
                onClick={onLoad}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 shadow-sm hover:border-cPrimary200 hover:text-cPrimary700 disabled:cursor-wait disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                title="Load earlier conversation messages"
            >
                {loading ? <LoaderCircle size={13} className="animate-spin" /> : null}
                {loading ? "Loading earlier messages..." : "Scroll up or click to load earlier messages"}
            </button>
        </div>
    );
}