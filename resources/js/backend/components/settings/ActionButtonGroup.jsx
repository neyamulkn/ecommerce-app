import { Check, Loader2, RotateCcw, Save } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";

export default function ActionButtonGroup({
    onSave,
    onReset,
    saving = false,
    saved = false,
    disableSave = false,
    saveLabel = "Save Changes",
    resetLabel = "Reset",
    className,
}) {
    return (
        <div className={cn("flex flex-wrap items-center gap-2", className)}>
            {typeof onReset === "function" ? (
                <Button
                    type="button"
                    variant="outline"
                    onClick={onReset}
                    disabled={saving}
                    className="h-10 rounded-xl border-border/80 bg-white px-4 text-settings-ink hover:bg-settings-surface-muted"
                >
                    <RotateCcw className="h-4 w-4" />
                    {resetLabel}
                </Button>
            ) : null}
            <Button
                type="button"
                onClick={onSave}
                disabled={disableSave || saving}
                className={cn(
                    "h-10 rounded-xl px-5 text-white shadow-[0_12px_26px_-18px_rgba(12,74,110,0.75)]",
                    saved
                        ? "bg-green-600 hover:bg-green-600"
                        : "bg-settings-brand hover:bg-settings-brand-deep"
                )}
            >
                {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                ) : saved ? (
                    <Check className="h-4 w-4" />
                ) : (
                    <Save className="h-4 w-4" />
                )}
                {saving ? "Saving..." : saved ? "Saved" : saveLabel}
            </Button>
        </div>
    );
}
