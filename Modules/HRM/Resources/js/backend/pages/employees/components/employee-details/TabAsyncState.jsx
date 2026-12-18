import { AlertCircle, LoaderCircle, RefreshCcw } from "lucide-react";

import { Button } from "@backend/components/ui/button";

export function TabLoading({ message = "Loading..." }) {
    return (
        <div className="flex min-h-32 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
            <LoaderCircle className="size-4 animate-spin text-cPrimary600" /> {message}
        </div>
    );
}

export function TabLoadError({ message, onRetry }) {
    return (
        <div className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center">
            <AlertCircle className="size-6 text-rose-500" />
            <p className="mt-2 text-sm font-medium text-rose-800">{message || "This information could not be loaded."}</p>
            {onRetry ? (
                <Button type="button" size="sm" variant="outline" className="mt-3 gap-1.5" onClick={onRetry}>
                    <RefreshCcw className="size-3.5" /> Try Again
                </Button>
            ) : null}
        </div>
    );
}
