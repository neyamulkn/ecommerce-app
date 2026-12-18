import { CheckCircle2, ChevronDown, Loader2, SlidersHorizontal, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";

import { b2bWholesaleService } from "../services/b2bWholesaleService";

const inputClass =
    "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";

export default function B2BCustomerGroupRuleBuilder({
    value = {},
    onChange,
    onCountChange,
    refreshToken = 0,
    leftHeader,
}) {
    const [definitions, setDefinitions] = useState([]);
    const [filters, setFilters] = useState(value || {});
    const [preview, setPreview] = useState(null);
    const [previewing, setPreviewing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [openGroups, setOpenGroups] = useState([]);
    const excludedIds = useMemo(
        () =>
            Array.isArray(filters.exclude_customer_ids)
                ? filters.exclude_customer_ids.map(Number)
                : [],
        [filters.exclude_customer_ids]
    );
    useEffect(() => setFilters(value || {}), [value]);

    useEffect(() => {
        b2bWholesaleService.groupMeta().then((response) => {
            const items = (response.data?.data?.filters || []).filter(
                (filter) => filter.type !== "hidden"
            );
            setDefinitions(items);
            setOpenGroups([items[0]?.group].filter(Boolean));
        });
    }, []);

    const groups = useMemo(() => {
        const result = {};
        definitions.forEach((filter) => {
            const group = filter.group || "More filters";
            result[group] = [...(result[group] || []), filter];
        });
        return Object.entries(result);
    }, [definitions]);

    const activeFilters = useMemo(
        () =>
            definitions.filter((definition) => {
                const filterValue = filters[definition.key];
                return (
                    filterValue !== undefined &&
                    filterValue !== null &&
                    filterValue !== "" &&
                    filterValue !== false
                );
            }),
        [definitions, filters]
    );

    const previewNow = useCallback(
        async (page = 1, append = false) => {
            append ? setLoadingMore(true) : setPreviewing(true);
            try {
                const response = await b2bWholesaleService.previewGroup(filters, {
                    page,
                    per_page: 15,
                });
                const next = response.data?.data || null;
                setPreview((current) =>
                    append && current && next
                        ? {
                              ...next,
                              customers: [...(current.customers || []), ...(next.customers || [])],
                          }
                        : next
                );
                onCountChange?.(Number(next?.estimated_count || 0));
            } finally {
                append ? setLoadingMore(false) : setPreviewing(false);
            }
        },
        [filters, onCountChange]
    );

    useEffect(() => {
        const timer = setTimeout(() => previewNow(), 350);
        return () => clearTimeout(timer);
    }, [previewNow, refreshToken]);

    const setFilter = (key, nextValue) => {
        const next = { ...filters };
        if (
            nextValue === "" ||
            nextValue === false ||
            nextValue === null ||
            (Array.isArray(nextValue) && nextValue.length === 0)
        ) {
            delete next[key];
        } else {
            next[key] = nextValue;
        }
        setFilters(next);
        onChange?.(next);
    };

    const toggleCustomer = (customerId) => {
        const id = Number(customerId);
        setFilter(
            "exclude_customer_ids",
            excludedIds.includes(id)
                ? excludedIds.filter((item) => item !== id)
                : [...excludedIds, id]
        );
    };

    const toggleShown = () => {
        const allShownSelected = shownIds.every((id) => !excludedIds.includes(id));
        setFilter(
            "exclude_customer_ids",
            allShownSelected
                ? [...new Set([...excludedIds, ...shownIds])]
                : excludedIds.filter((id) => !shownIds.includes(id))
        );
    };

    const clearFilters = () => {
        setFilters({});
        onChange?.({});
    };

    const matchedCount = Number(preview?.matched_count ?? preview?.estimated_count ?? 0);
    const selectedCount = Number(preview?.estimated_count || 0);
    const shownIds = (preview?.customers || []).map((customer) => Number(customer.id));
    const shownCount = shownIds.length;
    const remainingCount = Math.max(0, matchedCount - shownCount);
    const allShownSelected =
        shownIds.length > 0 && shownIds.every((id) => !excludedIds.includes(id));

    return (
        <>
            <div className="space-y-5 p-5 lg:overflow-y-auto md:p-6">
                {leftHeader}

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
                                >
                                    {filter.label}
                                    {filters[filter.key] !== true ? `: ${filters[filter.key]}` : ""}
                                    <X size={12} />
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        No filter means every active customer matches this group.
                    </div>
                )}

                <div className="space-y-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <SlidersHorizontal size={16} className="text-violet-600" /> Customer filters
                    </h3>
                    {groups.map(([group, groupFilters]) => {
                        const expanded = openGroups.includes(group);
                        const activeCount = groupFilters.filter((filter) =>
                            activeFilters.some((active) => active.key === filter.key)
                        ).length;

                        return (
                            <section
                                key={group}
                                className="overflow-visible rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-cDarkView"
                            >
                                <button
                                    type="button"
                                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                                    onClick={() =>
                                        setOpenGroups((current) =>
                                            current.includes(group)
                                                ? current.filter((item) => item !== group)
                                                : [...current, group]
                                        )
                                    }
                                >
                                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                        {group}
                                    </span>
                                    <span className="flex items-center gap-2">
                                        {activeCount ? (
                                            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">
                                                {activeCount}
                                            </span>
                                        ) : null}
                                        <ChevronDown
                                            size={16}
                                            className={`text-slate-400 transition ${expanded ? "rotate-180" : ""}`}
                                        />
                                    </span>
                                </button>
                                {expanded ? (
                                    <div className="grid gap-4 border-t border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-900/20">
                                        {groupFilters.map((filter) => (
                                            <FilterField
                                                key={filter.key}
                                                definition={filter}
                                                value={filters[filter.key]}
                                                onChange={(nextValue) =>
                                                    setFilter(filter.key, nextValue)
                                                }
                                            />
                                        ))}
                                    </div>
                                ) : null}
                            </section>
                        );
                    })}
                </div>
            </div>

            <aside className="flex min-h-0 flex-col border-t border-slate-200 bg-slate-50 p-5 lg:overflow-hidden lg:border-l lg:border-t-0 md:p-6 dark:border-slate-700 dark:bg-slate-900/30">
                <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                    <div className="flex shrink-0 items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2">
                            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold">
                                    {matchedCount.toLocaleString()} customers match /{" "}
                                    {selectedCount.toLocaleString()} selected
                                </p>
                                <p className="mt-1 text-xs text-emerald-700">
                                    Matching customers receive active B2B access.
                                </p>
                            </div>
                        </div>
                        {shownIds.length ? (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 min-h-0 shrink-0 px-2 text-[11px]"
                                onClick={toggleShown}
                            >
                                {allShownSelected ? "Deselect shown" : "Select shown"}
                            </Button>
                        ) : null}
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-emerald-200 bg-white/75 px-3">
                        {previewing && !preview ? (
                            <div className="flex min-h-52 items-center justify-center">
                                <Loader2 className="size-5 animate-spin text-emerald-600" />
                            </div>
                        ) : preview?.customers?.length ? (
                            preview.customers.map((customer) => {
                                const included = !excludedIds.includes(Number(customer.id));
                                return (
                                    <label
                                        key={customer.id}
                                        className="flex cursor-pointer items-center gap-3 border-b border-emerald-100 py-3 last:border-b-0"
                                    >
                                        <Checkbox
                                            checked={included}
                                            onCheckedChange={() => toggleCustomer(customer.id)}
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-semibold">
                                                {customer.company_name || customer.name}
                                            </span>
                                            <span className="block truncate text-xs text-slate-500">
                                                {customer.name} ·{" "}
                                                {customer.phone || customer.email || "No contact"}
                                            </span>
                                        </span>
                                    </label>
                                );
                            })
                        ) : (
                            <div className="flex min-h-52 flex-col items-center justify-center text-center">
                                <Users className="mb-2 size-8 text-emerald-300" />
                                <p className="text-sm text-emerald-700">No customers match.</p>
                            </div>
                        )}
                    </div>

                    {preview?.pagination?.has_more ? (
                        <div className="flex shrink-0 justify-center">
                            <Button
                                type="button"
                                variant="outline"
                                className="h-8 min-h-0 rounded-full bg-white px-4 text-xs font-semibold shadow-sm"
                                disabled={loadingMore}
                                onClick={() =>
                                    previewNow((preview.pagination.current_page || 1) + 1, true)
                                }
                            >
                                {loadingMore
                                    ? "Loading..."
                                    : `Load ${Math.min(Number(preview.pagination.per_page || 15), remainingCount).toLocaleString()} more customers`}
                            </Button>
                        </div>
                    ) : null}
                </div>
            </aside>
        </>
    );
}

function FilterField({ definition, value, onChange }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
                {definition.label}
            </span>
            {definition.type === "select" ? (
                <select
                    className={inputClass}
                    value={value ?? ""}
                    onChange={(event) => onChange(event.target.value)}
                >
                    <option value="">Any</option>
                    {(definition.options || []).map((option) => (
                        <option key={option} value={option}>
                            {String(option)
                                .replaceAll("_", " ")
                                .replace(/^./, (letter) => letter.toUpperCase())}
                        </option>
                    ))}
                </select>
            ) : (
                <input
                    type="number"
                    min={definition.min}
                    max={definition.max}
                    className={inputClass}
                    value={value ?? ""}
                    placeholder={definition.placeholder || "Any"}
                    onChange={(event) =>
                        onChange(event.target.value === "" ? "" : Number(event.target.value))
                    }
                />
            )}
        </label>
    );
}
