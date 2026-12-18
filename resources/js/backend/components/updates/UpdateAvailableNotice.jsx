import { ArrowRight, ArrowUpCircle } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { Spinner } from "@backend/components/ui/spinner";

export default function UpdateAvailableNotice({
    summary,
    latestCoreVersion,
    onReview,
    checking,
    updating,
}) {
    if (!summary.checked || summary.total === 0) return null;

    const breakdown = [
        ["Modules", summary.counts.modules],
        ["Add-ons", summary.counts.addons],
        ["Themes", summary.counts.themes],
    ]
        .filter(([, count]) => count > 0)
        .map(([label, count]) => `${label}: ${count}`);
    if (summary.counts.core > 0) {
        breakdown.unshift(
            latestCoreVersion
                ? `Latest release: v${String(latestCoreVersion).replace(/^v/i, "")}`
                : "App update available"
        );
    }

    return (
        <div
            role="status"
            className="flex flex-col gap-4 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
            <div className="flex items-start gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                    <ArrowUpCircle className="size-6" />
                </div>
                <div>
                    <h3 className="text-base font-semibold text-indigo-950">
                        {summary.total} {summary.total === 1 ? "update" : "updates"} available
                    </h3>
                    <p className="mt-1 text-sm text-indigo-800">{breakdown.join(" · ")}</p>
                    <p className="mt-1 text-xs leading-5 text-indigo-700">
                        Review the changes before updating your site.
                    </p>
                </div>
            </div>
            <Button
                type="button"
                onClick={onReview}
                disabled={checking || updating}
                title="Check the latest releases and review updates before installing"
                className="shrink-0 bg-indigo-600 text-white hover:bg-indigo-700"
            >
                {checking ? <Spinner className="size-4" /> : null}
                {checking ? "Checking..." : "Review updates"}
                {!checking ? <ArrowRight className="size-4" /> : null}
            </Button>
        </div>
    );
}
