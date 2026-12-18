import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";

export default function MultiSelectDropdown({
    name,
    required,
    value,
    options = [],
    placeholder = "Select options",
    searchPlaceholder = "Search...",
    emptyText = "No options found.",
    error,
    onChange,
    onSearchChange,
    loading = false,
    compactSummary = false,
    compactSummaryLabel,
}) {
    const wrapperRef = useRef(null);
    const dropdownRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [dropdownPosition, setDropdownPosition] = useState(null);
    const [portalTarget, setPortalTarget] = useState(null);
    const selectedValues = (Array.isArray(value) ? value : []).map(String);
    const selectedOptions = options.filter((option) =>
        selectedValues.includes(String(option.value))
    );
    const selectedLabels = selectedOptions.map((option) => option.label);
    const compactSelectionLabel = compactSummaryLabel
        ? compactSummaryLabel({ selectedOptions, options })
        : selectedOptions.length === options.length && options.length > 1
          ? `All ${options.length} options selected`
          : selectedOptions.length > 1
            ? `${selectedOptions[0].label} +${selectedOptions.length - 1} more`
            : selectedOptions[0]?.label;
    const filteredOptions = options.filter((option) => {
        const haystack = [option.label, option.value, option.country_code, option.searchText]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

        return haystack.includes(search.toLowerCase());
    });

    useEffect(() => {
        if (!open) return undefined;

        const closeOnOutsideClick = (event) => {
            if (
                wrapperRef.current &&
                !wrapperRef.current.contains(event.target) &&
                !dropdownRef.current?.contains(event.target)
            ) {
                setOpen(false);
            }
        };

        document.addEventListener("mousedown", closeOnOutsideClick);
        return () => document.removeEventListener("mousedown", closeOnOutsideClick);
    }, [open]);

    const updateDropdownPosition = useCallback(() => {
        const rect = wrapperRef.current?.getBoundingClientRect();
        if (!rect) return;

        const gap = 4;
        const viewportPadding = 8;
        const estimatedHeight = 300;
        const dialogContent = wrapperRef.current.closest('[data-slot="dialog-content"]');
        const containerRect = dialogContent?.getBoundingClientRect();
        const boundary = containerRect || {
            top: 0,
            right: window.innerWidth,
            bottom: window.innerHeight,
            left: 0,
            width: window.innerWidth,
        };
        const availableBelow = boundary.bottom - rect.bottom - viewportPadding;
        const availableAbove = rect.top - boundary.top - viewportPadding;
        const opensUpward = availableBelow < estimatedHeight && availableAbove > availableBelow;
        const width = Math.min(rect.width, boundary.width - viewportPadding * 2);
        const left = Math.min(
            Math.max(boundary.left + viewportPadding, rect.left),
            boundary.right - width - viewportPadding
        );

        setPortalTarget(dialogContent || document.body);
        setDropdownPosition({
            position: dialogContent ? "absolute" : "fixed",
            left: dialogContent ? left - boundary.left : left,
            top: dialogContent
                ? (opensUpward ? rect.top - gap : rect.bottom + gap) - boundary.top
                : opensUpward
                  ? rect.top - gap
                  : rect.bottom + gap,
            width,
            maxHeight: Math.max(
                160,
                Math.min(320, opensUpward ? availableAbove - gap : availableBelow - gap)
            ),
            transform: opensUpward ? "translateY(-100%)" : undefined,
            zIndex: 99999,
        });
    }, []);

    useEffect(() => {
        if (!open) return undefined;

        updateDropdownPosition();
        window.addEventListener("resize", updateDropdownPosition);
        window.addEventListener("scroll", updateDropdownPosition, true);

        return () => {
            window.removeEventListener("resize", updateDropdownPosition);
            window.removeEventListener("scroll", updateDropdownPosition, true);
        };
    }, [open, updateDropdownPosition]);

    const toggleOption = (optionValue) => {
        const nextValue = String(optionValue);
        const next = selectedValues.includes(nextValue)
            ? selectedValues.filter((item) => item !== nextValue)
            : [...selectedValues, nextValue];

        onChange(next);
    };

    const removeOption = (event, optionValue) => {
        event.preventDefault();
        event.stopPropagation();
        onChange(selectedValues.filter((item) => item !== String(optionValue)));
    };

    return (
        <div ref={wrapperRef} className="relative">
            <input
                type="hidden"
                name={name}
                required={required}
                value={selectedValues.join(",")}
                readOnly
            />
            <div
                title={selectedLabels.length ? selectedLabels.join(", ") : placeholder}
                className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-md border bg-white px-3 py-2 text-left text-sm ${error ? "border-red-500 bg-red-50" : "border-gray-200 focus-within:border-blue-500"}`}
                onClick={() => {
                    updateDropdownPosition();
                    setOpen(true);
                }}
            >
                <span
                    className={
                        selectedOptions.length
                            ? "flex max-h-28 min-w-0 flex-1 flex-wrap gap-1 overflow-y-auto"
                            : "min-w-0 flex-1 truncate text-gray-400"
                    }
                >
                    {selectedOptions.length && compactSummary ? (
                        <span className="truncate font-medium text-slate-700">
                            {compactSelectionLabel}
                        </span>
                    ) : selectedOptions.length ? (
                        selectedOptions.map((option) => (
                            <span
                                key={option.value}
                                className="inline-flex max-w-full items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700"
                            >
                                <OptionMedia option={option} />
                                <span className="truncate">{option.label}</span>
                                <button
                                    type="button"
                                    className="ml-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
                                    onClick={(event) => removeOption(event, option.value)}
                                    title={`Remove ${option.label}`}
                                    aria-label={`Remove ${option.label}`}
                                >
                                    <X size={12} strokeWidth={2.5} />
                                </button>
                            </span>
                        ))
                    ) : (
                        placeholder
                    )}
                </span>
                <button
                    type="button"
                    className="inline-flex size-6 shrink-0 items-center justify-center rounded text-gray-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
                    onClick={(event) => {
                        event.stopPropagation();
                        updateDropdownPosition();
                        setOpen((current) => !current);
                    }}
                    title={open ? "Close options" : "Open options"}
                    aria-label={open ? "Close options" : "Open options"}
                    aria-expanded={open}
                >
                    <ChevronDown
                        size={16}
                        className={open ? "rotate-180 transition" : "transition"}
                    />
                </button>
            </div>
            {open && dropdownPosition
                ? createPortal(
                      <div
                          ref={dropdownRef}
                          style={dropdownPosition}
                          className="flex flex-col overflow-hidden rounded-md border border-gray-200 bg-white shadow-xl"
                      >
                          <div className="p-2">
                              <input
                                  autoFocus
                                  type="text"
                                  value={search}
                                  placeholder={searchPlaceholder}
                                  className="w-full rounded-md border border-blue-500 px-3 py-2 text-sm outline-none"
                                  onChange={(event) => {
                                      setSearch(event.target.value);
                                      onSearchChange?.(event.target.value);
                                  }}
                              />
                          </div>
                          <div className="min-h-0 flex-1 overflow-y-auto py-1">
                              {loading ? (
                                  <p role="status" className="px-3 py-2 text-sm text-gray-400">
                                      Loading options...
                                  </p>
                              ) : null}
                              {filteredOptions.length
                                  ? filteredOptions.map((option) => {
                                        const checked = selectedValues.includes(
                                            String(option.value)
                                        );

                                        return (
                                            <button
                                                key={option.value}
                                                type="button"
                                                title={option.label}
                                                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50 ${checked ? "bg-gray-50 text-gray-900" : "text-gray-700"}`}
                                                onClick={() => toggleOption(option.value)}
                                            >
                                                <span className="flex min-w-0 items-center gap-2">
                                                    <OptionMedia option={option} />
                                                    <span className="min-w-0 truncate">
                                                        {option.label}
                                                    </span>
                                                </span>
                                                {checked ? (
                                                    <Check
                                                        size={16}
                                                        className="shrink-0 text-gray-600"
                                                    />
                                                ) : null}
                                            </button>
                                        );
                                    })
                                  : !loading && (
                                        <p className="px-3 py-3 text-sm text-gray-400">
                                            {emptyText}
                                        </p>
                                    )}
                          </div>
                      </div>,
                      portalTarget || document.body
                  )
                : null}
        </div>
    );
}

function OptionMedia({ option }) {
    if (option.image) {
        return (
            <img
                src={option.image}
                alt=""
                className="h-4 w-5 shrink-0 rounded-sm border border-slate-200 object-cover"
                loading="lazy"
            />
        );
    }

    const flag = countryFlag(option.country_code);

    return flag ? <span className="shrink-0 text-sm leading-none">{flag}</span> : null;
}

function countryFlag(code) {
    const normalized = String(code || "")
        .trim()
        .toUpperCase();
    if (!/^[A-Z]{2}$/.test(normalized)) return "";

    return normalized
        .split("")
        .map((char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
        .join("");
}
