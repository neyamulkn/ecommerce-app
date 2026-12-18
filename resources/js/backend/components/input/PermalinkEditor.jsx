import { Check, Pencil, X } from "lucide-react";
import { useState } from "react";

import { createSlug } from "@backend/hooks/useSlugGenerator";

export default function PermalinkEditor({
    value = "",
    prefix,
    placeholder = "your-url",
    onChange,
    onCancel,
    originalValue = "",
    published = false,
    error,
    disabled = false,
}) {
    const [editing, setEditing] = useState(false);
    const [beforeEdit, setBeforeEdit] = useState("");

    const startEditing = () => {
        setBeforeEdit(value);
        setEditing(true);
    };
    const finishEditing = () => {
        const normalized = createSlug(value);
        if (!normalized) return;
        if (normalized !== value) onChange(normalized);
        setEditing(false);
    };
    const cancelEditing = () => {
        onChange(beforeEdit);
        onCancel?.(beforeEdit);
        setEditing(false);
    };

    return (
        <div className="mt-1.5 text-sm">
            <input type="hidden" name="slug" value={value} readOnly />
            {editing ? (
                <div className="flex min-h-9 flex-wrap items-center gap-2">
                    <span className="shrink-0 text-cTextLightGray">Permalink: {prefix}</span>
                    <input
                        name="slug_draft"
                        aria-label="URL slug"
                        aria-invalid={Boolean(error)}
                        className="common-input-text min-h-8 min-w-0 flex-1 rounded-br8 border border-cGray200 bg-white px-2 py-1 text-cGray800 outline-none focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView dark:text-white"
                        value={value}
                        onChange={(event) => onChange(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter") {
                                event.preventDefault();
                                finishEditing();
                            }
                            if (event.key === "Escape") cancelEditing();
                        }}
                        disabled={disabled}
                        autoFocus
                    />
                    <button
                        type="button"
                        title="Save URL"
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-br8 border border-cGray200 bg-white px-2.5 text-xs font-semibold text-cGray700 hover:border-cPrimary300 hover:text-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView dark:text-white"
                        onClick={finishEditing}
                        disabled={disabled || !createSlug(value)}
                    >
                        <Check size={13} /> OK
                    </button>
                    <button
                        type="button"
                        title="Cancel URL editing"
                        className="inline-flex h-8 shrink-0 items-center gap-1 px-1.5 text-xs font-medium text-cTextLightGray hover:text-red-600"
                        onClick={cancelEditing}
                        disabled={disabled}
                    >
                        <X size={13} /> Cancel
                    </button>
                </div>
            ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-cTextLightGray">Permalink:</span>
                    <span className="break-all text-cPrimary600">
                        {prefix}
                        {value || placeholder}
                    </span>
                    <button
                        type="button"
                        title="Edit URL"
                        className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-cGray600 hover:text-cPrimary600 dark:text-cGray300"
                        onClick={startEditing}
                        disabled={disabled}
                    >
                        <Pencil size={12} /> Edit
                    </button>
                </div>
            )}
            {error ? (
                <p className="mt-1 text-xs text-red-600" role="alert">
                    {error}
                </p>
            ) : null}
            {published && originalValue && value !== originalValue ? (
                <p className="mt-1 text-xs text-amber-700">
                    Changing this URL may break links to the published page.
                </p>
            ) : null}
        </div>
    );
}
