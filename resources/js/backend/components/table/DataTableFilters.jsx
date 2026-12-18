import { AnimatePresence, motion } from "framer-motion";
import { Filter, RotateCcw, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import DateRangeInput from "@backend/components/input/DateRangeInput";
import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import StaffSelect from "@backend/components/input/StaffSelect";
import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";

const inputClass =
    "common-input-text h-9 w-full rounded-br8 border border-cGray200 bg-white px-3 text-sm outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const dropdownAnimation = {
    hidden: { opacity: 0, y: -10, scale: 0.98 },
    visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { duration: 0.25, ease: "easeOut" },
    },
    exit: {
        opacity: 0,
        y: -8,
        scale: 0.98,
        transition: { duration: 0.18, ease: "easeIn" },
    },
};

function isSearchAllowed(filters, minCharSearch = {}) {
    return Object.entries(minCharSearch).every(([key, min]) => {
        const value = filters[key];

        if (typeof value !== "string") return true;

        return value.length === 0 || value.length >= min;
    });
}

function pickFieldFilters(filters, fields) {
    return fields.reduce((selected, field) => {
        if (field.type === "date-range") {
            const startName = field.startName || field.name;
            const endName = field.endName || `${field.name}_end`;
            selected[startName] = filters[startName];
            selected[endName] = filters[endName];
            return selected;
        }

        selected[field.name] = filters[field.name];
        return selected;
    }, {});
}

function fieldFilterValue(filters, field) {
    if (field.type !== "date-range") return filters[field.name];

    const startName = field.startName || field.name;
    const endName = field.endName || `${field.name}_end`;

    return {
        start: filters[startName],
        end: filters[endName],
    };
}

function hasFilterValue(value) {
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === "object") {
        return Object.values(value).some(
            (item) => item !== "" && item !== null && item !== undefined
        );
    }

    return value !== "" && value !== null && value !== undefined && value !== false;
}

export default function DataTableFilters({
    fields = [],
    filters = {},
    setFilters,
    manual = true,
    minCharSearch = {},
    debounceMs = 400,
    onChange,
    onSearch,
    onReset,
    title,
    variant = "inline",
    className,
    actionsClassName,
    actionButtonName,
    resetVisible = true,
    compactReset = false,
    // Extra buttons shown after the Filters button in the dropdown variant (e.g. a column picker).
    toolbarActions = null,
    // Dropdown variant only: widen the panel or lay its fields out in columns.
    dropdownClassName,
    dropdownGridClassName,
}) {
    const [filterOpen, setFilterOpen] = useState(false);
    const [focusedDateFields, setFocusedDateFields] = useState({});
    const dropdownRef = useRef(null);
    const initialized = useRef(false);
    const onSearchRef = useRef(onSearch);
    const minCharSearchRef = useRef(minCharSearch);
    const previousFiltersRef = useRef(JSON.stringify(filters));

    useEffect(() => {
        onSearchRef.current = onSearch;
    }, [onSearch]);

    useEffect(() => {
        minCharSearchRef.current = minCharSearch;
    }, [minCharSearch]);

    useEffect(() => {
        if (variant !== "dropdown" || !filterOpen) return;

        const closeOnOutsideClick = (event) => {
            if (event.target.closest?.('[data-searchable-select-dropdown]')) return;

            if (!dropdownRef.current?.contains(event.target)) {
                setFilterOpen(false);
            }
        };

        document.addEventListener("mousedown", closeOnOutsideClick);

        return () => document.removeEventListener("mousedown", closeOnOutsideClick);
    }, [filterOpen, variant]);

    useEffect(() => {
        if (manual) return;

        const currentFilters = JSON.stringify(pickFieldFilters(filters, fields));

        if (!initialized.current) {
            initialized.current = true;
            previousFiltersRef.current = currentFilters;
            return;
        }

        if (previousFiltersRef.current === currentFilters) return;

        previousFiltersRef.current = currentFilters;

        if (!isSearchAllowed(filters, minCharSearchRef.current)) return;

        const timeout = window.setTimeout(() => {
            onSearchRef.current?.(filters);
        }, debounceMs);

        return () => window.clearTimeout(timeout);
    }, [debounceMs, fields, filters, manual]);

    const updateFilter = (name, value) => {
        setFilters((current) => ({ ...current, [name]: value }));
        onChange?.(name, value);
    };

    const setDateFieldFocus = (name, focused) => {
        setFocusedDateFields((current) => ({ ...current, [name]: focused }));
    };

    const toggleMultiValue = (name, value) => {
        setFilters((current) => {
            const selected = Array.isArray(current[name]) ? current[name] : [];
            const next = selected.includes(value)
                ? selected.filter((item) => item !== value)
                : [...selected, value];

            return { ...current, [name]: next };
        });
        onChange?.(name, value);
    };

    const clearFilters = () => {
        if (onReset) {
            onReset();
            return;
        }

        setFilters((current) => {
            const next = { ...current };

            fields.forEach((field) => {
                if (field.type === "date-range") {
                    next[field.startName || field.name] = "";
                    next[field.endName || `${field.name}_end`] = "";
                    return;
                }

                next[field.name] =
                    field.type === "multi-select" || field.type === "checkbox"
                        ? []
                        : field.type === "range"
                          ? {}
                          : "";
            });

            return next;
        });
    };

    const renderField = (field) => {
        if (field.type === "toggle") {
            const toggleValue = field.toggleValue ?? true;
            const active = filters[field.name] === toggleValue;

            return (
                <button
                    key={field.name}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateFilter(field.name, active ? "" : toggleValue)}
                    className={cn(
                        "inline-flex h-9 w-full items-center justify-center rounded-br8 border px-3 text-sm font-medium transition-colors sm:w-auto",
                        active
                            ? "border-cPrimary600 bg-cHintBlue text-cPrimary700"
                            : "border-cGray200 bg-white text-cGray700 hover:border-cPrimary400 hover:text-cPrimary700",
                        field.inputClassName,
                        field.className
                    )}
                >
                    {field.label || "Enabled"}
                </button>
            );
        }

        return (
            <label key={field.name} className={cn("block text-sm", field.className)}>
                {field.label ? (
                    <span className="input-label block text-cGray900 dark:text-cDarkText">
                        {field.label}
                    </span>
                ) : null}

                {field.type === "async-searchable-select" ? (
                    <AsyncSearchableSelect
                        key={field.endpoint}
                        value={filters[field.name] ?? ""}
                        endpoint={field.endpoint}
                        remoteSearch
                        clearable
                        placeholder={field.placeholder || "Search and select record"}
                        emptyText={field.emptyMessage}
                        triggerClassName={field.inputClassName}
                        onChange={(value) => updateFilter(field.name, value)}
                    />
                ) : field.type === "staff-select" ? (
                    <StaffSelect
                        value={filters[field.name] ?? ""}
                        status={field.status ?? "active"}
                        clearable
                        placeholder={field.placeholder || "Search and select staff"}
                        triggerClassName={field.inputClassName}
                        onChange={(value) => updateFilter(field.name, value)}
                    />
                ) : field.type === "select" ? (
                    <select
                        value={filters[field.name] ?? ""}
                        onChange={(event) => updateFilter(field.name, event.target.value)}
                        className={cn(inputClass, field.inputClassName)}
                    >
                        <option value="">{field.placeholder || "Select"}</option>
                        {(field.options || []).map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                ) : field.type === "date-range" ? (
                    <DateRangeInput
                        noLabel
                        name={field.startName || field.name}
                        endName={field.endName || `${field.name}_end`}
                        minDate={field.min}
                        maxDate={field.max}
                        placeholder={field.placeholder || "Select date range"}
                        value={{
                            start: filters[field.startName || field.name] || "",
                            end: filters[field.endName || `${field.name}_end`] || "",
                        }}
                        onChange={({ start, end }) => {
                            const startName = field.startName || field.name;
                            const endName = field.endName || `${field.name}_end`;
                            setFilters((current) => ({
                                ...current,
                                [startName]: start,
                                [endName]: end,
                            }));
                            onChange?.(field.name, { start, end });
                        }}
                        triggerClassName={field.inputClassName}
                    />
                ) : field.type === "multi-select" ? (
                    <select
                        multiple
                        value={filters[field.name] || []}
                        onChange={(event) =>
                            updateFilter(
                                field.name,
                                Array.from(event.target.selectedOptions, (option) => option.value)
                            )
                        }
                        className={cn(inputClass, "min-h-24 py-2", field.inputClassName)}
                    >
                        {(field.options || []).map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                ) : field.type === "checkbox" ? (
                    <div
                        className={cn(
                            "flex min-h-9 flex-wrap gap-3 rounded-br8 border common-border-color bg-white px-3 py-2 dark:bg-cDarkView",
                            field.inputClassName
                        )}
                    >
                        {(field.options || []).map((option) => (
                            <label
                                key={option.value}
                                className="flex items-center gap-2 text-sm text-cGray600 dark:text-cDarkText"
                            >
                                <input
                                    type="checkbox"
                                    checked={(filters[field.name] || []).includes(option.value)}
                                    onChange={() => toggleMultiValue(field.name, option.value)}
                                />
                                {option.label}
                            </label>
                        ))}
                    </div>
                ) : field.type === "radio" ? (
                    <div
                        className={cn(
                            "flex min-h-9 flex-wrap gap-3 rounded-br8 border common-border-color bg-white px-3 py-2 dark:bg-cDarkView",
                            field.inputClassName
                        )}
                    >
                        {(field.options || []).map((option) => (
                            <label
                                key={option.value}
                                className="flex items-center gap-2 text-sm text-cGray600 dark:text-cDarkText"
                            >
                                <input
                                    name={field.name}
                                    type="radio"
                                    checked={filters[field.name] === option.value}
                                    onChange={() => updateFilter(field.name, option.value)}
                                />
                                {option.label}
                            </label>
                        ))}
                    </div>
                ) : field.type === "range" ? (
                    <div className="grid grid-cols-2 gap-2">
                        <input
                            type="number"
                            value={filters[field.name]?.min || ""}
                            placeholder={field.placeholder?.min || "Min"}
                            onChange={(event) =>
                                updateFilter(field.name, {
                                    ...filters[field.name],
                                    min: event.target.value,
                                })
                            }
                            className={cn(inputClass, field.inputClassName)}
                        />
                        <input
                            type="number"
                            value={filters[field.name]?.max || ""}
                            placeholder={field.placeholder?.max || "Max"}
                            onChange={(event) =>
                                updateFilter(field.name, {
                                    ...filters[field.name],
                                    max: event.target.value,
                                })
                            }
                            className={cn(inputClass, field.inputClassName)}
                        />
                    </div>
                ) : (
                    <div className="relative">
                        {field.name === "search" || field.type === "search" ? (
                            <Search
                                size={16}
                                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cGray400"
                            />
                        ) : null}
                        <input
                            type={
                                field.type === "search" ||
                                (field.type === "date" &&
                                    !filters[field.name] &&
                                    !focusedDateFields[field.name])
                                    ? "text"
                                    : field.type || "text"
                            }
                            value={filters[field.name] ?? ""}
                            placeholder={field.placeholder || field.label || ""}
                            onFocus={() =>
                                field.type === "date" && setDateFieldFocus(field.name, true)
                            }
                            onBlur={() =>
                                field.type === "date" && setDateFieldFocus(field.name, false)
                            }
                            onChange={(event) => updateFilter(field.name, event.target.value)}
                            className={cn(
                                inputClass,
                                (field.name === "search" || field.type === "search") && "pl-9",
                                field.inputClassName
                            )}
                        />
                    </div>
                )}
            </label>
        );
    };

    const renderTitle = () => {
        if (!title) return null;

        if (typeof title === "string") {
            return (
                <h6 className="font-medium text-lg text-cGray900 dark:text-cDarkText">{title}</h6>
            );
        }

        return <div className="font-medium text-lg text-cGray900 dark:text-cDarkText">{title}</div>;
    };

    const renderInlineField = (field) => {
        const isSearchField = field.name === "search" || field.type === "search";
        const isWideField = ["checkbox", "date-range", "multi-select", "radio", "range"].includes(
            field.type
        );

        return renderField({
            ...field,
            className: cn(
                "w-full flex-none sm:w-48",
                isSearchField && "sm:w-72",
                isWideField && "sm:w-64",
                field.inlineClassName,
                field.className
            ),
        });
    };

    const applyFiltersAndCloseDropdown = () => {
        onSearch?.(filters);
        setFilterOpen(false);
    };

    if (!fields.length) return null;

    if (variant === "toolbar") {
        return (
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    onSearch?.(filters);
                }}
                className={cn(
                    "relative m-0 flex flex-col gap-3 rounded-xl border common-border-color bg-white p-3 shadow-sales-report dark:bg-cDarkView xl:flex-row xl:items-center",
                    className
                )}
            >
                {title ? <div className="shrink-0">{renderTitle()}</div> : null}
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 xl:flex xl:items-center">
                    {fields.map((field) => (
                        <div
                            key={field.name}
                            className={cn(
                                "min-w-0",
                                (field.name === "search" || field.type === "search") &&
                                    "sm:col-span-2 xl:flex-1",
                                field.toolbarClassName
                            )}
                        >
                            {renderField({ ...field, label: null })}
                        </div>
                    ))}
                    {manual ? (
                        <Button type="submit" className="h-9 gap-2">
                            <Search size={15} /> {actionButtonName ?? "Search"}
                        </Button>
                    ) : null}
                    {onReset && compactReset ? (
                        <Button
                            type="button"
                            variant="outline"
                            className={cn(
                                "h-9 w-9 shrink-0 border-red-200 px-0 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700",
                                !resetVisible && "invisible pointer-events-none"
                            )}
                            onClick={onReset}
                            aria-label="Clear filters"
                            title="Clear all filters"
                            tabIndex={resetVisible ? 0 : -1}
                        >
                            <RotateCcw size={14} />
                            <span className="sr-only">Clear filters</span>
                        </Button>
                    ) : onReset && resetVisible ? (
                        <Button
                            type="button"
                            variant="outline"
                            className="h-9 shrink-0 gap-2"
                            onClick={onReset}
                        >
                            <RotateCcw size={14} />
                            Reset
                        </Button>
                    ) : null}
                </div>
            </form>
        );
    }

    if (variant === "compact") {
        const activeFilters = fields.some((field) =>
            hasFilterValue(fieldFilterValue(filters, field))
        );

        return (
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    onSearch?.(filters);
                }}
                className={cn(
                    "relative m-0 flex flex-col gap-3 rounded-t-xl border border-b-0 common-border-color bg-white p-4 shadow-sales-report dark:bg-cDarkView lg:flex-row lg:items-center lg:justify-between [&+.data-table-shell]:!mt-0 [&+.data-table-shell]:!rounded-b-xl [&+.data-table-shell]:!rounded-t-none",
                    className
                )}
            >
                {title ? <div className="shrink-0">{renderTitle()}</div> : null}
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center lg:justify-end">
                    {fields.map((field) => {
                        const isSearch = field.name === "search" || field.type === "search";

                        return (
                            <div
                                key={field.name}
                                className={cn(
                                    "min-w-0",
                                    isSearch && "sm:col-span-2 lg:w-full lg:max-w-80",
                                    !isSearch && "sm:min-w-40 lg:flex-none",
                                    field.compactClassName
                                )}
                            >
                                {renderField({
                                    ...field,
                                    label: field.type === "toggle" ? field.label : null,
                                })}
                            </div>
                        );
                    })}
                    {manual ? (
                        <Button type="submit" className="h-9 gap-2">
                            <Search size={15} /> {actionButtonName ?? "Search"}
                        </Button>
                    ) : null}
                    {onReset && compactReset && activeFilters ? (
                        <Button
                            type="button"
                            variant="outline"
                            className="h-9 w-9 shrink-0 border-red-200 px-0 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                            onClick={clearFilters}
                            aria-label="Clear filters"
                            title="Clear all filters"
                        >
                            <RotateCcw size={14} />
                            <span className="sr-only">Clear filters</span>
                        </Button>
                    ) : null}
                </div>
            </form>
        );
    }

    if (variant === "dropdown") {
        const searchFields = fields.filter(
            (field) => field.name === "search" || field.type === "search" || field.showInToolbar
        );
        const dropdownFields = fields.filter((field) => !searchFields.includes(field));
        const activeDropdownFilters = dropdownFields.filter((field) => {
            const value = fieldFilterValue(filters, field);

            return typeof field.isActiveFilter === "function"
                ? field.isActiveFilter(value, filters)
                : hasFilterValue(value);
        }).length;

        return (
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    applyFiltersAndCloseDropdown();
                }}
                className={cn(
                    "relative m-0 flex flex-col gap-3 rounded-t-xl border border-b-0 common-border-color bg-white p-4 shadow-sales-report dark:bg-cDarkView md:flex-row md:items-center md:justify-between [&+.data-table-shell]:!mt-0 [&+.data-table-shell]:!rounded-b-xl [&+.data-table-shell]:!rounded-t-none",
                    className
                )}
            >
                <div className="flex items-center gap-3">{renderTitle()}</div>

                <div className="grid flex-wrap items-end gap-3 sm:flex md:items-center md:gap-3">
                    {searchFields.map((field) => (
                        <div key={field.name} className={cn("sm:min-w-40", field.toolbarClassName)}>
                            {renderField({ ...field, label: null })}
                        </div>
                    ))}

                    {manual ? (
                        <Button type="submit" className="h-9 gap-2">
                            <Search size={15} /> {actionButtonName ?? "Apply Filter"}
                        </Button>
                    ) : null}

                    {dropdownFields.length ? (
                        <div ref={dropdownRef} className="relative">
                            <Button
                                type="button"
                                variant="outline"
                                className="h-9 gap-2 border-cPrimary600 text-cPrimary700 hover:bg-cHintBlue"
                                onClick={() => setFilterOpen((open) => !open)}
                            >
                                <Filter size={15} />
                                <span>Filters</span>
                                {activeDropdownFilters ? (
                                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-cPrimary600 px-1.5 text-xs font-semibold text-white">
                                        {activeDropdownFilters}
                                    </span>
                                ) : null}
                            </Button>

                            <AnimatePresence>
                                {filterOpen ? (
                                    <motion.div
                                        initial="hidden"
                                        animate="visible"
                                        exit="exit"
                                        variants={dropdownAnimation}
                                        className={cn(
                                            "absolute right-0 top-[calc(100%+8px)] z-30 w-[min(320px,calc(100vw-2rem))] origin-top-right rounded-br12 border common-border-color bg-white p-4 shadow-sales-report dark:bg-cDarkView",
                                            dropdownClassName
                                        )}
                                    >
                                        <div className={cn("grid gap-4", dropdownGridClassName)}>
                                            {dropdownFields.map(renderField)}
                                        </div>
                                        <div className="mt-4 flex items-center justify-between border-t common-border-color pt-4">
                                            <button
                                                type="button"
                                                onClick={clearFilters}
                                                className="text-sm font-medium text-cTextLightGray transition hover:text-cPrimary700"
                                            >
                                                Clear all
                                            </button>
                                            <button
                                                type="button"
                                                onClick={
                                                    manual === true
                                                        ? applyFiltersAndCloseDropdown
                                                        : () => setFilterOpen(false)
                                                }
                                                className="text-sm font-medium text-cPrimary700 transition hover:text-cPrimary900"
                                            >
                                                Done
                                            </button>
                                        </div>
                                    </motion.div>
                                ) : null}
                            </AnimatePresence>
                        </div>
                    ) : null}

                    {toolbarActions}
                </div>
            </form>
        );
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                onSearch?.(filters);
            }}
            className={cn(
                "flex flex-wrap items-end justify-between gap-3 rounded-br12 border common-border-color bg-white p-4 shadow-sales-report dark:bg-cDarkView",
                className
            )}
        >
            {title ? <div className="min-w-[50px] self-center">{renderTitle()}</div> : null}
            <div className="flex flex-wrap items-end gap-3">
                {fields.map(renderInlineField)}

                {manual || onReset ? (
                    <div className={cn("flex shrink-0 items-end gap-2", actionsClassName)}>
                        {manual ? (
                            <Button type="submit" className="h-9 gap-2">
                                <Search size={15} /> {actionButtonName ?? "Search"}
                            </Button>
                        ) : null}
                        {onReset ? (
                            <Button
                                type="button"
                                variant="outline"
                                className="h-9 gap-2"
                                onClick={onReset}
                            >
                                <RotateCcw size={14} /> Reset
                            </Button>
                        ) : null}
                    </div>
                ) : null}
            </div>
        </form>
    );
}
