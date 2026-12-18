import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

function SearchableSelect({
    value = "",
    options = [],
    onChange,
    placeholder = "Select option",
    searchPlaceholder = "Search...",
    emptyText = "No options found",
    disabled = false,
    autoOpen = false,
    clearable = true,
    className = "",
    name,
    required = false,
    validationLabel,
    portal = true,
    onAddCustom,
    addCustomLabel = "Add Custom Item",
}) {
    const wrapperRef = useRef(null);
    const dropdownRef = useRef(null);
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [dropdownPosition, setDropdownPosition] = useState(null);
    const [portalTarget, setPortalTarget] = useState(null);
    const preparedOptions = useMemo(() => prepareSelectOptions(options), [options]);
    const selectedOptionValue = value ? String(value) : "";
    const selectedOption = useMemo(
        () => preparedOptions.find((option) => option.value === selectedOptionValue),
        [preparedOptions, selectedOptionValue]
    );

    const updateDropdownPosition = useCallback(() => {
        const wrapper = wrapperRef.current;
        const rect = wrapper?.getBoundingClientRect();
        if (!wrapper || !rect) return;

        const gap = 4;
        const viewportPadding = 8;
        const availableBelow = window.innerHeight - rect.bottom - viewportPadding;
        const availableAbove = rect.top - viewportPadding;
        const opensUpward = availableBelow < 280 && availableAbove > availableBelow;
        const width = Math.min(Math.max(rect.width, 240), window.innerWidth - viewportPadding * 2);
        const viewportLeft = Math.min(
            Math.max(viewportPadding, rect.left),
            window.innerWidth - width - viewportPadding
        );
        const modalTarget = wrapper.closest(
            '[data-slot="dialog-content"], [data-slot="sheet-content"], [data-slot="drawer-content"]'
        );
        const target = modalTarget || document.body;
        const targetRect = modalTarget?.getBoundingClientRect();
        const offsetLeft = targetRect?.left || 0;
        const offsetTop = targetRect?.top || 0;

        setPortalTarget(target);
        setDropdownPosition({
            position: modalTarget ? "absolute" : "fixed",
            left: viewportLeft - offsetLeft,
            top: (opensUpward ? rect.top - gap : rect.bottom + gap) - offsetTop,
            width,
            transform: opensUpward ? "translateY(-100%)" : undefined,
            zIndex: 99999,
        });
    }, []);

    useEffect(() => {
        if (!autoOpen || disabled) return;
        if (portal) updateDropdownPosition();
        setIsOpen(true);
    }, [autoOpen, disabled, portal, updateDropdownPosition]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                wrapperRef.current &&
                !wrapperRef.current.contains(event.target) &&
                !dropdownRef.current?.contains(event.target)
            ) {
                setIsOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);

        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        if (!isOpen || !portal) return undefined;

        updateDropdownPosition();
        const handlePositionChange = () => updateDropdownPosition();
        window.addEventListener("resize", handlePositionChange);
        window.addEventListener("scroll", handlePositionChange, true);

        return () => {
            window.removeEventListener("resize", handlePositionChange);
            window.removeEventListener("scroll", handlePositionChange, true);
        };
    }, [isOpen, portal, updateDropdownPosition]);

    const displayedOptions = useMemo(() => {
        const trimmedSearch = searchQuery.trim().toLowerCase();

        if (!trimmedSearch) {
            return preparedOptions;
        }

        return preparedOptions.filter((option) => {
            const haystack = [
                option.label,
                option.value,
                option.description,
                option.searchText,
                option.name,
                option.title,
                option.slug,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return haystack.includes(trimmedSearch);
        });
    }, [preparedOptions, searchQuery]);
    const customName = displayedOptions.length === 0 ? searchQuery.trim() : "";
    const customActionLabel = customName ? `Add “${customName}”` : addCustomLabel;

    const handleSelect = useCallback(
        (option) => {
            onChange?.(option.value, option);
            setSearchQuery("");
            setIsOpen(false);
        },
        [onChange]
    );

    const handleClear = useCallback(
        (event) => {
            event.stopPropagation();
            onChange?.("", null);
            setSearchQuery("");
        },
        [onChange]
    );

    return (
        <div ref={wrapperRef} className="relative w-full">
            {name ? (
                <input
                    type="hidden"
                    name={name}
                    value={selectedOptionValue}
                    required={required}
                    data-label={validationLabel}
                    readOnly
                />
            ) : null}
            <button
                type="button"
                className={`flex w-full items-center justify-between gap-2 rounded-md border p-2 text-left text-sm ${
                    disabled
                        ? "cursor-not-allowed bg-gray-50 text-gray-400"
                        : "bg-white text-gray-800"
                } ${className}`}
                onClick={() => {
                    if (disabled) return;
                    if (!isOpen && portal) updateDropdownPosition();
                    setIsOpen((current) => !current);
                }}
                disabled={disabled}
                title={selectedOption?.label || placeholder}
            >
                <span
                    className={
                        selectedOption
                            ? "flex min-w-0 items-center gap-2 text-gray-800"
                            : "truncate text-gray-400"
                    }
                >
                    {selectedOption ? <OptionMedia option={selectedOption} /> : null}
                    <span className="truncate">{selectedOption?.label || placeholder}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-gray-400">
                    {clearable && selectedOptionValue && !disabled ? (
                        <span
                            role="button"
                            tabIndex={-1}
                            onClick={handleClear}
                            title="Clear selection"
                        >
                            <X size={15} />
                        </span>
                    ) : (
                        <ChevronDown
                            size={16}
                            className={isOpen ? "rotate-180 transition" : "transition"}
                        />
                    )}
                </span>
            </button>

            {isOpen ? (
                <DropdownLayer
                    portal={portal}
                    position={dropdownPosition}
                    dropdownRef={dropdownRef}
                    portalTarget={portalTarget}
                >
                    <div className="flex items-center gap-2 border-b border-gray-100 px-2 py-2">
                        <Search size={15} className="text-gray-400" />
                        <input
                            autoFocus
                            className="min-w-0 flex-1 border-0 p-0 text-sm outline-none"
                            value={searchQuery}
                            onChange={(event) => setSearchQuery(event.target.value)}
                            placeholder={searchPlaceholder}
                            onKeyDown={(event) => {
                                if (event.key === "Escape") setIsOpen(false);
                            }}
                        />
                    </div>

                    <div className="max-h-64 overflow-y-auto py-1">
                        {displayedOptions.length ? (
                            displayedOptions.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    className={`flex w-full cursor-pointer items-center gap-2 border-b border-gray-100 px-3 py-2 text-left text-sm hover:bg-blue-50 ${
                                        option.value === selectedOptionValue
                                            ? "bg-blue-50 text-blue-700"
                                            : "text-gray-700"
                                    }`}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => handleSelect(option)}
                                    title={option.label}
                                >
                                    <OptionMedia option={option} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate">{option.label}</span>
                                        {option.description ? (
                                            <span className="block truncate text-xs text-gray-400">
                                                {option.description}
                                            </span>
                                        ) : null}
                                    </span>
                                    {option.value === selectedOptionValue ? (
                                        <Check size={15} className="shrink-0" />
                                    ) : null}
                                </button>
                            ))
                        ) : (
                            <div className="px-3 py-4 text-center text-sm text-gray-400">
                                {emptyText}
                            </div>
                        )}
                    </div>
                    {onAddCustom && customName ? (
                        <button
                            type="button"
                            title={customActionLabel}
                            className="flex w-full items-center gap-2 border-t border-gray-100 px-3 py-2 text-left text-sm font-semibold text-blue-600 hover:bg-blue-50"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                                setSearchQuery("");
                                setIsOpen(false);
                                onAddCustom(customName);
                            }}
                        >
                            <Plus size={16} /> <span className="min-w-0 truncate">{customActionLabel}</span>
                        </button>
                    ) : null}
                </DropdownLayer>
            ) : null}
        </div>
    );
}

function DropdownLayer({ portal, position, dropdownRef, portalTarget, children }) {
    const dropdown = (
        <div
            ref={dropdownRef}
            data-searchable-select-dropdown
            style={portal && position ? position : undefined}
            className={`${portal && position ? "pointer-events-auto" : "absolute left-0 right-0 z-50 mt-1"} overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg`}
        >
            {children}
        </div>
    );

    return portal && position && portalTarget && typeof document !== "undefined"
        ? createPortal(dropdown, portalTarget)
        : dropdown;
}
function prepareSelectOptions(options = []) {
    return options.map((option) => ({
        ...option,
        value: String(option?.value ?? ""),
        label: String(option?.label ?? ""),
        description: option?.description ?? "",
        image: option?.image,
        searchText: option?.searchText,
        name: option?.name,
        title: option?.title,
        slug: option?.slug,
        country_code: option?.country_code,
    }));
}

function OptionMedia({ option }) {
    if (option.image) {
        return (
            <img
                src={option.image}
                alt=""
                className="h-4 w-6 shrink-0 rounded border object-cover"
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

export default memo(SearchableSelect);
