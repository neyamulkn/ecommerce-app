import { Check, X } from "lucide-react";
import React from "react";

const MediaPickerBulkActions = ({ selectedCount, onClearSelected, onSelectSelected }) => {
    if (!selectedCount) return null;

    return (
        <div className="absolute right-0 top-0 flex max-w-full flex-wrap items-center justify-end gap-2 ">

            <button
                type="button"
                onClick={onClearSelected}
                title="Clear selected files"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
                <X size={13} />
                Clear selection
            </button>
            <button
                type="button"
                onClick={onSelectSelected}
                title="Select files"
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-green-600 px-3 text-xs font-semibold text-white transition hover:bg-green-700"
            >
                <Check size={14} />
                {selectedCount === 1 ? "Use file" : `Use selected (${selectedCount})`}
            </button>
        </div>
    );
};

export default React.memo(MediaPickerBulkActions);
