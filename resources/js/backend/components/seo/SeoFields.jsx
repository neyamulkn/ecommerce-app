const defaultInputClassName = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";

const compactText = (value) => String(value || "").replace(/\s+/g, " ").trim();

const countState = (count, min, max) => {
    if (count === 0) return "empty";
    if (count < min) return "short";
    if (count > max) return "long";

    return "good";
};

const barColorClass = (state) => {
    if (state === "good") return "bg-emerald-500";
    if (state === "long") return "bg-amber-500";
    if (state === "short") return "bg-sky-500";

    return "bg-cGray200";
};

const counterTextClass = (state) => {
    if (state === "good") return "text-emerald-600";
    if (state === "long") return "text-amber-600";

    return "text-cTextLightGray";
};

const progressWidth = (count, max) => `${Math.min(100, Math.round((count / max) * 100))}%`;

function SeoCounter({ count, min, max }) {
    if (count === 0) return null;

    const state = countState(count, min, max);

    return (
        <div className="mt-1.5 space-y-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-cGray100 dark:bg-cDarkView">
                <span className={`block h-full rounded-full ${barColorClass(state)}`} style={{ width: progressWidth(count, max) }} />
            </div>
            <div className={`text-xs ${counterTextClass(state)}`}>
                {count} / {max}
            </div>
        </div>
    );
}

function SeoField({ label, error, children }) {
    return (
        <div>
            <label className="mb-1.5 block text-fs14 font-semibold text-cGray800 dark:text-white">{label}</label>
            {children}
            {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
        </div>
    );
}

export default function SeoFields({
    value = {},
    onChange,
    errors = {},
    titleField = "meta_title",
    descriptionField = "meta_description",
    sourceTitle = "",
    previewUrl = "",
    inputClassName = defaultInputClassName,
    titleMin = 30,
    titleMax = 60,
    descriptionMin = 90,
    descriptionMax = 160,
    showPreview = false,
}) {
    const metaTitle = value?.[titleField] || "";
    const metaDescription = value?.[descriptionField] || "";
    const previewTitle = compactText(metaTitle || sourceTitle) || "Untitled page";
    const previewDescription = compactText(metaDescription) || "Add a meta description to improve the search result preview.";
    const previewDisplayUrl = compactText(previewUrl) || "example.com";

    const setField = (name, nextValue) => {
        if (onChange) onChange(name, nextValue);
    };

    return (
        <div className="space-y-4">
            <div className={showPreview ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]" : "space-y-4"}>
                <div className="space-y-4">
                    <SeoField label="Meta title" error={errors[titleField]}>
                        <input
                            name={titleField}
                            className={inputClassName}
                            value={metaTitle}
                            onChange={(event) => setField(titleField, event.target.value)}
                            placeholder={compactText(sourceTitle) || "SEO title"}
                        />
                        <SeoCounter count={compactText(metaTitle).length} min={titleMin} max={titleMax} />
                    </SeoField>

                    <SeoField label="Meta description" error={errors[descriptionField]}>
                        <textarea
                            name={descriptionField}
                            rows={4}
                            className={inputClassName}
                            value={metaDescription}
                            onChange={(event) => setField(descriptionField, event.target.value)}
                            placeholder="Short search result description"
                        />
                        <SeoCounter count={compactText(metaDescription).length} min={descriptionMin} max={descriptionMax} />
                    </SeoField>
                </div>

                {showPreview ? (
                <aside className="rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-fs14 font-semibold text-cGray800 dark:text-white">Search Preview</h3>
                        <span className="rounded-br8 bg-white px-2 py-0.5 text-xs text-cTextLightGray dark:bg-cDarkBody">SEO</span>
                    </div>
                    <div className="rounded-br8 bg-white p-3 dark:bg-cDarkBody">
                        <p className="truncate text-xs text-cTextLightGray">{previewDisplayUrl}</p>
                        <p className="mt-1 line-clamp-2 text-base font-medium text-blue-700 dark:text-blue-400">{previewTitle}</p>
                        <p className="mt-1 line-clamp-3 text-sm leading-5 text-cGray700 dark:text-cGray300">{previewDescription}</p>
                    </div>
                </aside>
                ) : null}
            </div>
        </div>
    );
}
