import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";

export default function TagsInput({
    onChange,
    options = [],
    value = [],
    canEdit = false,
    disabled = false,
    saving = false,
    allowCreate = true,
    createButtonLabel = "Add tag",
    emptyText = "No tags",
    placeholder = "Search or create tag...",
    ...overrides
}) {
    const {
        chipClassName = "",
        className = "",
        colorKey = "color",
        defaultColor = "#64748b",
        dropdownClassName = "",
        labelKey = "name",
        mode = "button", //button, inline
        valueKey = "id",
        inputClassName = "",
        maxOptions = 8,
        onCreateTag,
        outputFormat = "object",
    } = overrides;
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const editable = canEdit && !disabled;
    const tagConfig = { colorKey, defaultColor, labelKey, valueKey };
    const normalizedOptions = normalizeTags(options, tagConfig);
    const tags = normalizeSelectedTags(value, normalizedOptions, tagConfig);
    const selectedIds = new Set(tags.map((tag) => String(tag.id)).filter(Boolean));
    const selectedNames = new Set(tags.map((tag) => tag.name.toLowerCase()));
    const filteredOptions = normalizedOptions.filter((tag) => {
        const matchesSearch = tag.name.toLowerCase().includes(search.trim().toLowerCase());
        const notSelected = tag.id ? !selectedIds.has(String(tag.id)) : !selectedNames.has(tag.name.toLowerCase());

        return matchesSearch && notSelected;
    });
    const searchText = search.trim();
    const exactMatch = normalizedOptions.some((tag) => tag.name.toLowerCase() === searchText.toLowerCase())
        || selectedNames.has(searchText.toLowerCase());
    const inlineMode = mode === "inline";

    useEffect(() => {
        if (!open) {
            return undefined;
        }

        const closePicker = (event) => {
            if (event.target.closest("[data-tags-input]")) {
                return;
            }

            setOpen(false);
        };

        document.addEventListener("mousedown", closePicker);

        return () => document.removeEventListener("mousedown", closePicker);
    }, [open]);

    const emitChange = (nextTags) => {
        onChange?.(formatOutput(nextTags, { colorKey, labelKey, outputFormat, valueKey }));
    };

    const addTag = (tag) => {
        emitChange([...tags, tag]);
        setSearch("");
        setOpen(inlineMode);
    };

    const createTag = () => {
        const name = searchText;

        if (!name || !allowCreate) {
            return;
        }

        const createdTag = normalizeTag(onCreateTag?.(name) || { id: "", name, color: tagColorForName(name, defaultColor) }, {
            colorKey,
            defaultColor,
            labelKey,
            valueKey,
        });

        addTag(createdTag);
    };

    const removeTag = (tag) => {
        emitChange(tags.filter((current) => tagIdentity(current) !== tagIdentity(tag)));
    };

    const handleInputKeyDown = (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            filteredOptions[0] ? addTag(filteredOptions[0]) : createTag();
        }

        if (event.key === "Escape") {
            setOpen(false);
        }
    };

    const dropdown = open && editable ? (
        <div className={`absolute z-50 overflow-hidden rounded-md border border-slate-200 bg-white shadow-xl ${inlineMode ? "left-0 top-full mt-1 w-full" : "left-0 top-9 w-[min(320px,calc(100vw-3rem))]"} ${dropdownClassName}`}>
            {!inlineMode ? (
                <div className="border-b border-slate-100 p-2">
                    <input
                        autoFocus
                        className="h-10 w-full rounded-md border border-sky-500 px-3 text-sm text-slate-700 outline-none ring-2 ring-sky-100"
                        placeholder={placeholder}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        onKeyDown={handleInputKeyDown}
                    />
                </div>
            ) : null}
            <div className="max-h-56 overflow-y-auto py-1">
                {filteredOptions.slice(0, maxOptions).map((tag) => (
                    <button
                        key={tagIdentity(tag)}
                        type="button"
                        title={`Add ${tag.name}`}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50"
                        disabled={saving}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => addTag(tag)}
                    >
                        <span className="truncate">{tag.name}</span>
                    </button>
                ))}
                {allowCreate && searchText && !exactMatch ? (
                    <button
                        type="button"
                        title="Create tag"
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-sky-700 transition hover:bg-sky-50"
                        disabled={saving}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={createTag}
                    >
                        <Plus size={14} />
                        Create "{searchText}"
                    </button>
                ) : null}
                {filteredOptions.length === 0 && !searchText ? (
                    <p className="px-3 py-4 text-sm text-slate-400">
                        {allowCreate ? "No tags yet. Type to create one." : "No tags found."}
                    </p>
                ) : null}
            </div>
        </div>
    ) : null;

    if (inlineMode) {
        return (
            <div className={`relative min-w-0 ${className}`} data-tags-input>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {tags.map((tag) => (
                        <TagChip
                            canEdit={editable}
                            chipClassName={chipClassName}
                            key={tagIdentity(tag)}
                            onRemove={() => removeTag(tag)}
                            saving={saving}
                            tag={tag}
                        />
                    ))}
                    {editable ? (
                        <input
                            className={`h-7 min-w-[8rem] flex-1 border-0 bg-transparent px-1 text-sm text-slate-700 outline-none placeholder:text-slate-400 ${inputClassName}`}
                            disabled={saving}
                            placeholder={tags.length ? "" : placeholder}
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setOpen(true);
                            }}
                            onFocus={() => setOpen(true)}
                            onKeyDown={handleInputKeyDown}
                        />
                    ) : null}
                </div>
                {dropdown}
            </div>
        );
    }

    return (
        <div className={`relative min-w-0 ${className}`} data-tags-input>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                {tags.length > 0 ? tags.map((tag) => (
                    <TagChip
                        canEdit={editable}
                        chipClassName={chipClassName}
                        key={tagIdentity(tag)}
                        onRemove={() => removeTag(tag)}
                        saving={saving}
                        tag={tag}
                    />
                )) : (
                    <span className="text-sm text-slate-400">{emptyText}</span>
                )}
                {editable ? (
                    <button
                        type="button"
                        title={createButtonLabel}
                        className="inline-flex h-7 items-center gap-1.5 rounded-full border border-dashed border-slate-300 px-2.5 text-xs font-medium text-slate-500 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                        disabled={saving}
                        onClick={() => setOpen((current) => !current)}
                    >
                        <Plus size={13} />
                        {createButtonLabel}
                    </button>
                ) : null}
            </div>
            {dropdown}
        </div>
    );
}

function TagChip({ canEdit = false, chipClassName = "", onRemove, saving = false, tag }) {
    return (
        <span
            className={`inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border px-2 text-xs ${chipClassName}`}
            style={{ backgroundColor: `${tag.color}14`, borderColor: `${tag.color}33`, color: tag.color }}
        >
            <span className="truncate">{tag.name}</span>
            {canEdit ? (
                <button type="button" title={`Remove ${tag.name}`} className="rounded-full p-0.5 hover:bg-white/70" disabled={saving} onClick={onRemove}>
                    <X size={11} />
                </button>
            ) : null}
        </span>
    );
}

function normalizeTags(value, config) {
    return (Array.isArray(value) ? value : [])
        .map((tag) => normalizeTag(tag, config))
        .filter((tag) => tag.name);
}

function normalizeSelectedTags(value, options, config) {
    const optionsById = new Map(options.filter((tag) => tag.id).map((tag) => [String(tag.id), tag]));
    const optionsByName = new Map(options.map((tag) => [tag.name.toLowerCase(), tag]));

    return (Array.isArray(value) ? value : [])
        .map((tag) => {
            if (typeof tag === "string" || typeof tag === "number") {
                const key = String(tag);
                const option = optionsById.get(key) || optionsByName.get(key.toLowerCase());

                return option || normalizeTag(tag, config);
            }

            const normalizedTag = normalizeTag(tag, config);

            return normalizedTag.id
                ? optionsById.get(String(normalizedTag.id)) || normalizedTag
                : optionsByName.get(normalizedTag.name.toLowerCase()) || normalizedTag;
        })
        .filter((tag) => tag.name);
}

function normalizeTag(tag, { colorKey, defaultColor, labelKey, valueKey }) {
    if (typeof tag === "string" || typeof tag === "number") {
        return {
            color: defaultColor,
            id: typeof tag === "number" ? tag : "",
            name: String(tag),
            raw: tag,
        };
    }

    return {
        color: tag?.[colorKey] || tag?.color || defaultColor,
        id: tag?.[valueKey] || tag?.id || tag?.value || "",
        name: tag?.[labelKey] || tag?.name || tag?.label || tag?.title || "",
        raw: tag,
    };
}

function formatOutput(tags, { colorKey, labelKey, outputFormat, valueKey }) {
    if (outputFormat === "value") {
        return tags.map((tag) => tag.id || tag.name);
    }

    if (outputFormat === "label") {
        return tags.map((tag) => tag.name);
    }

    return tags.map((tag) => ({
        ...(typeof tag.raw === "object" && tag.raw !== null ? tag.raw : {}),
        [colorKey]: tag.color,
        [labelKey]: tag.name,
        [valueKey]: tag.id,
        color: tag.color,
        id: tag.id,
        name: tag.name,
    }));
}

function tagIdentity(tag) {
    return String(tag.id || tag.name).toLowerCase();
}

function tagColorForName(name = "", fallback = "#64748b") {
    const colors = ["#0ea5e9", "#7c3aed", "#059669", "#dc2626", "#f59e0b", "#db2777", "#64748b"];
    const index = String(name).split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length;

    return colors[index] || fallback;
}
