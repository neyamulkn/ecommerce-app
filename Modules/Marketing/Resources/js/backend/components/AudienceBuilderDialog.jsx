import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, SlidersHorizontal, Users, X } from "lucide-react";
import { Button } from "@backend/components/ui/button";
import SearchableSelect from "@backend/components/input/SearchableSelect";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { toastNotify } from "@backend/utils/toast";
import { Field, fieldClass } from "./MarketingComponents";
import { marketingService } from "../services/marketingService";

export function audienceSourceKey(audience) {
    return ["crm", "newsletter"].includes(audience?.filters?.source) ? audience.filters.source : "customers";
}

function defaultFiltersFor(source) {
    return Object.fromEntries([
        ["source", source?.key || "customers"],
        ...(source?.filters || [])
            .filter((filter) => filter.default_value !== null && filter.default_value !== undefined)
            .map((filter) => [filter.key, filter.default_value]),
    ]);
}

function firstFilterGroup(source) {
    return (source?.filters || []).find((filter) => filter.type !== "hidden")?.group || "";
}

export function AudienceSourceTabs({ sources, value, onChange }) {
    if (sources.length < 2) return null;

    return (
        <div
            className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
            role="tablist"
            aria-label="Audience source"
        >
            {sources.map((source) => (
                <button
                    key={source.key}
                    type="button"
                    role="tab"
                    aria-selected={value === source.key}
                    onClick={() => onChange(source.key)}
                    className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                        value === source.key
                            ? "bg-white text-violet-700 shadow-sm ring-1 ring-slate-200"
                            : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                    }`}
                >
                    {source.label}
                </button>
            ))}
        </div>
    );
}

export default function AudienceBuilderDialog({
    open,
    onOpenChange,
    sources,
    initialSource = "customers",
    audience = null,
    onSaved,
}) {
    const requestedSource = audience ? audienceSourceKey(audience) : initialSource;
    const availableInitialSource = sources.some((source) => source.key === requestedSource)
        ? requestedSource
        : sources[0]?.key || "customers";
    const [sourceKey, setSourceKey] = useState(availableInitialSource);
    const [form, setForm] = useState({ name: "", description: "", filters: {} });
    const [preview, setPreview] = useState(null);
    const [previewing, setPreviewing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [excludedIds, setExcludedIds] = useState([]);
    const [openGroups, setOpenGroups] = useState([]);
    const [selectedPreset, setSelectedPreset] = useState("");
    const [saving, setSaving] = useState(false);
    const source = useMemo(
        () => sources.find((item) => item.key === sourceKey) || sources[0],
        [sourceKey, sources]
    );
    const recipientLabel = sourceKey === "newsletter" ? "subscribers" : sourceKey === "crm" ? "leads" : "customers";
    const filterGroups = useMemo(() => {
        const groups = {};
        for (const filter of (source?.filters || []).filter((item) => item.type !== "hidden")) {
            const group = filter.group || "More filters";
            groups[group] = [...(groups[group] || []), filter];
        }

        return Object.entries(groups);
    }, [source]);
    const activeFilters = useMemo(
        () =>
            (source?.filters || []).filter((filter) => {
                if (filter.type === "hidden") return false;
                const value = form.filters[filter.key];
                return value !== undefined && value !== null && value !== "" && value !== false;
            }),
        [form.filters, source]
    );
    const selectedCount = preview
        ? Math.max(0, Number(preview.estimated_count || 0) - excludedIds.length)
        : null;

    useEffect(() => {
        if (!open) return;

        const requested = audience ? audienceSourceKey(audience) : initialSource;
        const nextSource = sources.some((item) => item.key === requested)
            ? requested
            : sources[0]?.key || "customers";
        const definition = sources.find((item) => item.key === nextSource);
        const savedFilters = { ...(audience?.filters || {}) };
        const savedExcludedIds = Array.isArray(savedFilters.exclude_recipient_ids)
            ? savedFilters.exclude_recipient_ids.map(Number)
            : [];
        delete savedFilters.exclude_recipient_ids;

        setSourceKey(nextSource);
        setForm({
            name: audience?.name || "",
            description: audience?.description || "",
            filters: {
                ...defaultFiltersFor(definition),
                ...savedFilters,
                source: nextSource,
            },
        });
        setPreview(null);
        setExcludedIds(savedExcludedIds);
        setOpenGroups([firstFilterGroup(definition)].filter(Boolean));
        setSelectedPreset("");
    }, [audience, initialSource, open, sources]);

    const changeSource = (nextSource) => {
        const definition = sources.find((item) => item.key === nextSource);
        setSourceKey(nextSource);
        setForm((current) => ({
            ...current,
            filters: defaultFiltersFor(definition),
        }));
        setPreview(null);
        setExcludedIds([]);
        setOpenGroups([firstFilterGroup(definition)].filter(Boolean));
        setSelectedPreset("");
    };
    const setFilter = (key, value) => {
        setForm((current) => {
            const filters = { ...current.filters };
            if (value === "" || value === false || value === null) delete filters[key];
            else filters[key] = value;

            return { ...current, filters };
        });
        setPreview(null);
        setExcludedIds([]);
        setSelectedPreset("");
    };
    const selectPreset = (preset) => {
        setForm({
            name: preset.name,
            description: `${source.label} audience`,
            filters: { ...defaultFiltersFor(source), ...(preset.filters || {}) },
        });
        setPreview(null);
        setExcludedIds([]);
        setSelectedPreset(preset.name);
    };
    const clearFilters = () => {
        setForm((current) => ({ ...current, filters: defaultFiltersFor(source) }));
        setPreview(null);
        setExcludedIds([]);
        setSelectedPreset("");
    };
    const toggleGroup = (group) =>
        setOpenGroups((current) =>
            current.includes(group) ? current.filter((item) => item !== group) : [...current, group]
        );
    const previewNow = async (page = 1, append = false) => {
        append ? setLoadingMore(true) : setPreviewing(true);
        try {
            const response = await marketingService.previewAudience(form.filters, {
                page,
                per_page: 15,
            });
            const next = response.data?.data || null;
            setPreview((current) =>
                append && current && next
                    ? {
                          ...next,
                          recipients: [...(current.recipients || []), ...(next.recipients || [])],
                      }
                    : next
            );
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to preview audience");
        } finally {
            append ? setLoadingMore(false) : setPreviewing(false);
        }
    };

    useEffect(() => {
        if (!open || !source) return undefined;

        const timer = setTimeout(() => previewNow(), 350);
        return () => clearTimeout(timer);
    }, [form.filters, open, source]);

    const toggleRecipient = (recipientId) => {
        const id = Number(recipientId);
        setExcludedIds((current) =>
            current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
        );
    };
    const save = async () => {
        if (!form.name.trim()) return;

        setSaving(true);
        try {
            const payload = {
                ...form,
                name: form.name.trim(),
                filters: {
                    ...form.filters,
                    exclude_recipient_ids: excludedIds.length ? excludedIds : undefined,
                },
                is_active: audience?.is_active ?? true,
            };
            const response = audience
                ? await marketingService.updateAudience(audience.id, payload)
                : await marketingService.createAudience(payload);
            const savedAudience = response.data?.data;
            toastNotify.success(audience ? "Audience updated." : "Audience saved and selected.");
            onSaved?.(savedAudience);
            onOpenChange(false);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to save audience");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[92vh] w-[min(1120px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0">
                <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-4 md:px-6">
                    <DialogHeader>
                        <DialogTitle>
                            {audience ? "Edit audience" : "Create custom audience"}
                        </DialogTitle>
                        <p className="text-sm text-slate-500">
                            Choose filters on the left and review matching {recipientLabel} before
                            saving.
                        </p>
                    </DialogHeader>
                    <div className="mt-4">
                        <AudienceSourceTabs
                            sources={sources}
                            value={sourceKey}
                            onChange={changeSource}
                        />
                    </div>
                    {audience && Number(audience.campaigns_count || 0) > 0 ? (
                        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                            Changes affect campaigns that have not launched yet. Completed campaign
                            history remains unchanged.
                        </div>
                    ) : null}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)] lg:overflow-hidden">
                    <div className="space-y-5 p-5 lg:overflow-y-auto md:p-6">
                        {source ? (
                            <>
                                <div>
                                    <p className="text-sm text-slate-500">{source.description}</p>
                                    <div className="mt-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(220px,280px)] sm:items-center">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-slate-900">
                                                Audience preset
                                            </p>
                                            <p className="mt-0.5 text-xs leading-5 text-slate-500">
                                                {selectedPreset
                                                    ? source.presets.find(
                                                          (preset) => preset.name === selectedPreset
                                                      )?.description
                                                    : "Optional shortcut. You can adjust every filter."}
                                            </p>
                                        </div>
                                        <select
                                            className={fieldClass}
                                            value={selectedPreset}
                                            onChange={(event) => {
                                                const preset = source.presets.find(
                                                    (item) => item.name === event.target.value
                                                );
                                                if (preset) selectPreset(preset);
                                                else clearFilters();
                                            }}
                                        >
                                            <option value="">Custom audience</option>
                                            {(source.presets || []).map((preset) => (
                                                <option key={preset.name} value={preset.name}>
                                                    {preset.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <Field label="Audience name *">
                                    <input
                                        autoFocus
                                        className={fieldClass}
                                        maxLength={150}
                                        value={form.name}
                                        onChange={(event) =>
                                            setForm((current) => ({
                                                ...current,
                                                name: event.target.value,
                                            }))
                                        }
                                        placeholder={`e.g. ${source.label} summer campaign`}
                                    />
                                </Field>

                                {activeFilters.length ? (
                                    <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-3">
                                        <div className="mb-2 flex items-center justify-between gap-3">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                                                Active filters
                                            </p>
                                            <button
                                                type="button"
                                                className="text-xs font-semibold text-violet-700 hover:underline"
                                                onClick={clearFilters}
                                            >
                                                Clear filters
                                            </button>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {activeFilters.map((filter) => (
                                                <button
                                                    key={filter.key}
                                                    type="button"
                                                    onClick={() => setFilter(filter.key, "")}
                                                    className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-violet-700 shadow-sm"
                                                    title={`Remove ${filter.label}`}
                                                >
                                                    {filter.label}
                                                    {form.filters[filter.key] !== true
                                                        ? `: ${form.filters[filter.key]}`
                                                        : ""}
                                                    <X className="size-3" />
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : null}

                                <div className="space-y-2">
                                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                        <SlidersHorizontal className="size-4 text-violet-600" />
                                        Audience filters
                                    </div>
                                    {filterGroups.map(([group, filters]) => {
                                        const expanded = openGroups.includes(group);
                                        const activeCount = filters.filter((filter) =>
                                            activeFilters.some(
                                                (active) => active.key === filter.key
                                            )
                                        ).length;

                                        return (
                                            <section
                                                key={group}
                                                className="overflow-visible rounded-xl border border-slate-200 bg-white"
                                            >
                                                <button
                                                    type="button"
                                                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                                                    onClick={() => toggleGroup(group)}
                                                    aria-expanded={expanded}
                                                >
                                                    <span className="text-sm font-semibold text-slate-800">
                                                        {group}
                                                    </span>
                                                    <span className="flex items-center gap-2">
                                                        {activeCount ? (
                                                            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">
                                                                {activeCount}
                                                            </span>
                                                        ) : null}
                                                        <ChevronDown
                                                            className={`size-4 text-slate-400 transition ${expanded ? "rotate-180" : ""}`}
                                                        />
                                                    </span>
                                                </button>
                                                {expanded ? (
                                                    <div className="grid gap-4 border-t border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2">
                                                        {filters.map((filter) => (
                                                            <AudienceFilter
                                                                key={filter.key}
                                                                definition={filter}
                                                                value={form.filters[filter.key]}
                                                                onChange={(value) =>
                                                                    setFilter(filter.key, value)
                                                                }
                                                            />
                                                        ))}
                                                    </div>
                                                ) : null}
                                            </section>
                                        );
                                    })}
                                </div>
                            </>
                        ) : null}
                    </div>

                    <aside className="flex min-h-0 flex-col border-t border-slate-200 bg-slate-50 p-5 lg:overflow-hidden lg:border-l lg:border-t-0 md:p-6">
                        {preview ? (
                            <AudiencePreview
                                preview={preview}
                                recipientLabel={recipientLabel}
                                excludedIds={excludedIds}
                                loadingMore={loadingMore}
                                onToggle={toggleRecipient}
                                onToggleShown={(recipientIds, shouldSelect) =>
                                    setExcludedIds((current) =>
                                        shouldSelect
                                            ? current.filter((id) => !recipientIds.includes(id))
                                            : [...new Set([...current, ...recipientIds])]
                                    )
                                }
                                onLoadMore={() =>
                                    previewNow((preview.pagination?.current_page || 1) + 1, true)
                                }
                            />
                        ) : (
                            <div className="flex min-h-52 flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                                {previewing
                                    ? `Finding matching ${recipientLabel}...`
                                    : `${sourceKey === "newsletter" ? "Subscriber" : sourceKey === "crm" ? "Lead" : "Customer"} results will appear here.`}
                            </div>
                        )}
                    </aside>
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4 md:px-6">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={previewing}
                        onClick={() => previewNow()}
                    >
                        {previewing ? "Refreshing..." : "Refresh results"}
                    </Button>
                    <Button
                        type="button"
                        disabled={saving || !form.name.trim() || selectedCount === 0}
                        onClick={save}
                    >
                        {saving
                            ? "Saving..."
                            : `${audience ? "Save changes" : "Save & use audience"}${selectedCount !== null ? ` (${selectedCount.toLocaleString()})` : ""}`}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function AudienceFilter({ definition, value, onChange }) {
    if (definition.type === "boolean") {
        return (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700">
                <input
                    type="checkbox"
                    checked={Boolean(value)}
                    onChange={(event) => onChange(event.target.checked)}
                    className="size-4 rounded border-slate-300 text-violet-600"
                />
                {definition.label}
            </label>
        );
    }

    if (definition.type === "searchable-select") {
        return (
            <Field label={definition.label}>
                <SearchableSelect
                    value={value || ""}
                    options={(definition.options || []).map((option) => ({
                        value: option,
                        label: option,
                    }))}
                    placeholder={`Any ${definition.label.toLowerCase()}`}
                    searchPlaceholder={`Search ${definition.label.toLowerCase()}...`}
                    emptyText={`No ${definition.label.toLowerCase()} found`}
                    onChange={(nextValue) => onChange(nextValue)}
                />
            </Field>
        );
    }

    return (
        <Field label={definition.label}>
            {definition.type === "select" ? (
                <select
                    className={fieldClass}
                    value={value || ""}
                    onChange={(event) => onChange(event.target.value)}
                >
                    <option value="">Any</option>
                    {(definition.options || []).map((option) => (
                        <option key={option} value={option}>
                            {option}
                        </option>
                    ))}
                </select>
            ) : (
                <input
                    type={
                        definition.type === "number"
                            ? "number"
                            : definition.type === "date"
                              ? "date"
                              : "text"
                    }
                    className={fieldClass}
                    min={definition.min}
                    max={definition.max}
                    value={value ?? ""}
                    onChange={(event) =>
                        onChange(
                            definition.type === "number" && event.target.value !== ""
                                ? Number(event.target.value)
                                : event.target.value
                        )
                    }
                    placeholder={definition.placeholder || "Any"}
                />
            )}
        </Field>
    );
}

function AudiencePreview({
    preview,
    recipientLabel,
    excludedIds,
    loadingMore,
    onToggle,
    onToggleShown,
    onLoadMore,
}) {
    const recipients = preview.recipients || [];
    const shownIds = recipients.map((recipient) => Number(recipient.id));
    const allShownSelected = shownIds.every((id) => !excludedIds.includes(id));
    const selectedCount = Math.max(0, Number(preview.estimated_count || 0) - excludedIds.length);

    return (
        <div className="flex min-h-0 flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 lg:flex-1">
            <div className="flex shrink-0 items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    <div className="min-w-0">
                        <p className="text-xs font-semibold">
                            {Number(preview.estimated_count || 0).toLocaleString()} {recipientLabel}{" "}
                            match / {selectedCount.toLocaleString()} selected
                        </p>
                        <p className="mt-1 text-xs text-emerald-700">
                            {Number(preview.with_email || 0).toLocaleString()} with email{preview.source !== "newsletter" ? <> /{" "}
                            {Number(preview.with_phone || 0).toLocaleString()} with phone /{" "}
                            {Number(preview.with_whatsapp || 0).toLocaleString()} WhatsApp-ready</> : null}
                        </p>
                    </div>
                </div>
                {recipients.length ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 min-h-0 shrink-0 px-2 text-[11px]"
                        onClick={() => onToggleShown(shownIds, !allShownSelected)}
                    >
                        {allShownSelected ? "Deselect shown" : "Select shown"}
                    </Button>
                ) : null}
            </div>
            {recipients.length ? (
                <div className="max-h-80 overflow-y-auto overscroll-contain rounded-lg border border-emerald-200 bg-white/70 lg:min-h-0 lg:flex-1 lg:max-h-none">
                    {recipients.map((recipient) => {
                        const checked = !excludedIds.includes(Number(recipient.id));

                        return (
                            <label
                                key={recipient.id}
                                className="flex cursor-pointer items-center gap-3 border-b border-emerald-100 px-3 py-2.5 last:border-b-0 hover:bg-emerald-50/70"
                            >
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => onToggle(recipient.id)}
                                    className="size-4 rounded border-slate-300 text-violet-600"
                                />
                                <Users className="size-4 text-emerald-600" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{recipient.name}</p>
                                    <p className="truncate text-xs text-slate-500">
                                        {recipient.email ||
                                            recipient.phone ||
                                            recipient.whatsapp_number ||
                                            "No delivery address"}
                                    </p>
                                </div>
                            </label>
                        );
                    })}
                </div>
            ) : null}
            {preview.pagination?.has_more ? (
                <div className="flex shrink-0 justify-center">
                    <Button
                        type="button"
                        variant="outline"
                        className="h-8 min-h-0 rounded-full bg-white px-4 text-xs font-semibold shadow-sm"
                        disabled={loadingMore}
                        onClick={onLoadMore}
                    >
                        {loadingMore ? "Loading..." : `Load 15 more ${recipientLabel}`}
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
