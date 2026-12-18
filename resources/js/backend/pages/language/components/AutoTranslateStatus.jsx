import { Check, Loader2, OctagonX, X } from "lucide-react";

import { Button } from "@backend/components/ui/button";

export default function AutoTranslateStatus({
    job,
    total,
    processed,
    progress,
    stopping = false,
    onStop,
    onDismiss,
}) {
    if (!job) {
        return null;
    }

    const isActive = ["queued", "running", "cancel_requested"].includes(job.status);
    const isStopping = stopping || job.status === "cancel_requested";
    const statusClass = job.status === "completed"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : job.status === "cancelled"
            ? "border-amber-200 bg-amber-50 text-amber-800"
        : job.status === "failed"
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-violet-200 bg-violet-50 text-violet-800";

    return (
        <div className={`mb-4 flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-sm ${statusClass}`}>
            <div className="flex items-start gap-2">
                {isActive ? (
                    <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin" />
                ) : job.status === "completed" ? (
                    <Check size={16} className="mt-0.5 shrink-0" />
                ) : (
                    <X size={16} className="mt-0.5 shrink-0" />
                )}

                <div>
                    <p className="font-semibold">
                        {job.status === "completed"
                            ? "Auto translation completed"
                            : job.status === "cancelled"
                                ? "Auto translation stopped"
                            : job.status === "failed"
                                ? "Auto translation failed"
                                : isStopping
                                    ? "Stopping auto translation..."
                                    : "Auto translation in progress"}
                    </p>
                    <p>{job.message || "Please wait while empty values are translated."}</p>

                    {total > 0 ? (
                        <div className="mt-2 w-full max-w-sm">
                            <div className="mb-1 flex items-center justify-between gap-3 text-xs font-medium opacity-80">
                                <span>{processed} of {total} processed</span>
                                <span>{progress}%</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-white/70 ring-1 ring-black/5">
                                <div
                                    className={`h-full rounded-full transition-all duration-500 ${
                                        job.status === "completed"
                                            ? "bg-emerald-500"
                                            : job.status === "cancelled"
                                                ? "bg-amber-500"
                                            : job.status === "failed"
                                                ? "bg-red-500"
                                                : "bg-violet-500"
                                    }`}
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>

            {isActive ? (
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 gap-1.5 border-violet-300 bg-white/70 text-violet-800 hover:bg-white"
                    disabled={isStopping}
                    onClick={onStop}
                >
                    {isStopping ? (
                        <Loader2 size={14} className="animate-spin" />
                    ) : (
                        <OctagonX size={14} />
                    )}
                    {isStopping ? "Stopping..." : "Stop Translation"}
                </Button>
            ) : (
                <button
                    type="button"
                    className="rounded px-2 py-1 text-xs font-semibold hover:bg-white/70"
                    onClick={onDismiss}
                >
                    Dismiss
                </button>
            )}
        </div>
    );
}
