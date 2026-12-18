import { Button } from "@backend/components/ui/button";

export default function InvoiceFormActions({
    saving,
    onSaveDraft,
    onSaveAndIssue,
    issueLabel = "Save & Issue",
}) {
    return (
        <div className="sticky bottom-0 z-20 -mx-2 flex flex-wrap justify-end gap-3 rounded-t-xl border border-b-0 border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-18px_rgba(15,23,42,0.35)] backdrop-blur md:mx-0">
            <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={onSaveDraft}
                className="h-10 rounded-lg px-4 font-semibold"
            >
                Save Draft
            </Button>
            <Button
                type="button"
                disabled={saving}
                onClick={onSaveAndIssue}
                className="h-10 rounded-lg px-5 font-semibold"
            >
                {saving ? "Saving..." : issueLabel}
            </Button>
        </div>
    );
}
