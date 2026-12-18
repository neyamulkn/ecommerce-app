import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";

function displayValue(value) {
    if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
    if (value === null || value === undefined || value === "") return "—";

    return String(value);
}

export default function EcommerceRecordViewDialog({ open, onOpenChange, title, subtitle, fields }) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {subtitle ? (
                        <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
                    ) : null}
                </DialogHeader>
                <dl className="grid gap-3 py-2 sm:grid-cols-2">
                    {fields.map((field) => (
                        <div
                            key={field.label}
                            className={`rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView ${field.fullWidth ? "sm:col-span-2" : ""}`}
                        >
                            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                {field.label}
                            </dt>
                            <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-white">
                                {displayValue(field.value)}
                            </dd>
                        </div>
                    ))}
                </dl>
            </DialogContent>
        </Dialog>
    );
}
