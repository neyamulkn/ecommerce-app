import { Building2, UserRound } from "lucide-react";

import RelatedRecord from "@backend/components/input/RelatedRecord";
import RelatedRecordSelect from "@backend/components/input/RelatedRecordSelect";

const choices = [
    { value: "customer", label: "Existing Customer", icon: Building2 },
    { value: "walk_in", label: "Walk-in Customer", icon: UserRound },
];

export default function InvoiceSourceSelector({ sourceType, sourceId, sourceRecord, disabled = false, onSourceTypeChange, onSourceIdChange }) {
    const isLinkedRecord = !["customer", "walk_in"].includes(sourceType);

    if (isLinkedRecord) {
        return (
            <div>
                <p className="text-sm font-medium text-slate-800">Related record</p>
                <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <RelatedRecord
                        record={sourceRecord}
                        emptyText="Related record unavailable"
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <p className="text-sm font-medium text-slate-800">Customer <span className="text-rose-500" aria-hidden="true">*</span></p>
                    <p className="mt-1 text-xs text-slate-400">Choose a saved customer or enter one-time billing details.</p>
                </div>
                <div className="inline-flex w-full rounded-lg bg-slate-100 p-1 sm:w-auto">
                {choices.map(({ value, label, icon: Icon }) => {
                    const active = sourceType === value;
                    return (
                        <button
                            key={value}
                            type="button"
                            disabled={disabled}
                            onClick={() => onSourceTypeChange(value)}
                            className={`flex min-h-9 flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition sm:flex-none ${active ? "bg-white text-cPrimary600 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`}
                        >
                            <Icon size={15} />
                            <span>{label}</span>
                        </button>
                    );
                })}
                </div>
            </div>

            {sourceType === "customer" ? (
                <RelatedRecordSelect
                    className="grid-cols-1"
                    disabled={disabled}
                    moduleKey="customer"
                    resourceType="customer"
                    value={sourceId}
                    recordPlaceholder="Search and select customer"
                    recordSearchPlaceholder="Search by name, phone or email..."
                    onChange={onSourceIdChange}
                />
            ) : (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
                    <UserRound className="mt-0.5 shrink-0" size={14} />
                    <span>Enter one-time billing details below. This will not create a permanent customer profile.</span>
                </div>
            )}
        </div>
    );
}
