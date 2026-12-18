import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import api from "@backend/api/axios";

const remoteOptionsCache = new Map();
const REMOTE_OPTIONS_CACHE_LIMIT = 200;

function cacheRemoteOptions(key, data) {
    if (remoteOptionsCache.has(key)) remoteOptionsCache.delete(key);
    remoteOptionsCache.set(key, data);

    if (remoteOptionsCache.size > REMOTE_OPTIONS_CACHE_LIMIT) {
        remoteOptionsCache.delete(remoteOptionsCache.keys().next().value);
    }
}

function AsyncSearchableSelect({
    endpoint,
    apiClient = api,
    value = "",
    initialOptions = [],
    valueKey = "id",
    labelKey = "title",
    descriptionKey,
    selectedParam = "selected_id",
    onChange,
    onSelectedOptionChange,
    params,
    limit = 50,
    remoteSearch = true,
    placeholder = "Select option",
    searchPlaceholder = "Search...",
    emptyText = "No options found",
    loadingText = "Loading options...",
    minSearchLength = 0,
    debounceMs = 250,
    disabled = false,
    clearable = true,
    className = "",
    triggerClassName = "",
    portal = true,
    autoOpen = false,
}) {
    const wrapperRef = useRef(null);
    const dropdownRef = useRef(null);
    const serializedParams = JSON.stringify(params || {});
    const requestParams = useMemo(() => JSON.parse(serializedParams), [serializedParams]);
    const initialSelectOptions = useMemo(
        () => prepareSelectOptions(initialOptions),
        [initialOptions]
    );
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [options, setOptions] = useState(initialSelectOptions);
    const [isLoading, setIsLoading] = useState(false);
    const [dropdownPosition, setDropdownPosition] = useState(null);
    const [portalTarget, setPortalTarget] = useState(null);

    const selectedValue = value ? String(value) : "";
    const apiIdentity = apiClient?.defaults?.baseURL || "default";
    const shouldSearchApi = endpoint && remoteSearch !== false && remoteSearch !== "false";
    const apiSearchQuery = shouldSearchApi ? searchQuery.trim() : "";
    const selectedOption = useMemo(
        () => options.find((option) => option.value === selectedValue),
        [options, selectedValue]
    );

    useEffect(() => {
        onSelectedOptionChange?.(selectedOption || null);
    }, [selectedOption, onSelectedOptionChange]);

    useEffect(() => {
        if (autoOpen && !disabled && endpoint) setIsOpen(true);
    }, [autoOpen, disabled, endpoint]);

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
        if (!isOpen || !portal) return;

        updateDropdownPosition();
        const handlePositionChange = () => updateDropdownPosition();
        window.addEventListener("resize", handlePositionChange);
        window.addEventListener("scroll", handlePositionChange, true);

        return () => {
            window.removeEventListener("resize", handlePositionChange);
            window.removeEventListener("scroll", handlePositionChange, true);
        };
    }, [isOpen, portal, updateDropdownPosition]);

    useEffect(() => {
        if (!initialSelectOptions.length) return;

        setOptions((current) => mergeUniqueOptions(current, initialSelectOptions));
    }, [initialSelectOptions]);

    useEffect(() => {
        if (!endpoint) return;
        if (!isOpen && !selectedValue) return;

        if (
            shouldSearchApi &&
            isOpen &&
            !selectedValue &&
            minSearchLength > 0 &&
            apiSearchQuery.length < minSearchLength
        ) {
            setOptions([]);
            return;
        }

        let active = true;
        const controller = new AbortController();

        if (shouldSearchApi && apiSearchQuery) {
            setIsLoading(true);
            setOptions([]);
        }

        const timer = setTimeout(
            () => {
                const queryParams = {
                    ...requestParams,
                    limit,
                    ...(shouldSearchApi && apiSearchQuery ? { search: apiSearchQuery } : {}),
                    ...(selectedValue && !apiSearchQuery ? { [selectedParam]: selectedValue } : {}),
                };
                const cacheKey = JSON.stringify([
                    shouldSearchApi ? "remote-search" : "initial-options",
                    apiIdentity,
                    endpoint,
                    queryParams,
                ]);
                const cachedData = remoteOptionsCache.get(cacheKey);

                if (cachedData) {
                    const cachedOptions = cachedData.map((item) =>
                        toSelectOption(item, {
                            valueKey,
                            labelKey,
                            descriptionKey,
                        })
                    );

                    setOptions((current) =>
                        shouldSearchApi && apiSearchQuery
                            ? cachedOptions
                            : mergeUniqueOptions(current, cachedOptions)
                    );
                    setIsLoading(false);
                    return;
                }

                setIsLoading(true);

                apiClient
                    .get(endpoint, { params: queryParams, signal: controller.signal })
                    .then((response) => {
                        if (!active) return;

                        const data = Array.isArray(response.data?.data) ? response.data.data : [];
                        const loadedOptions = data.map((item) =>
                            toSelectOption(item, {
                                valueKey,
                                labelKey,
                                descriptionKey,
                            })
                        );

                        cacheRemoteOptions(cacheKey, data);
                        setOptions((current) =>
                            shouldSearchApi && apiSearchQuery
                                ? loadedOptions
                                : mergeUniqueOptions(current, loadedOptions)
                        );
                    })
                    .catch(() => {
                        if (active && shouldSearchApi) setOptions([]);
                    })
                    .finally(() => {
                        if (active) setIsLoading(false);
                    });
            },
            shouldSearchApi ? debounceMs : 0
        );

        return () => {
            active = false;
            controller.abort();
            clearTimeout(timer);
        };
    }, [
        apiSearchQuery,
        apiClient,
        apiIdentity,
        debounceMs,
        descriptionKey,
        endpoint,
        isOpen,
        labelKey,
        limit,
        minSearchLength,
        requestParams,
        selectedParam,
        selectedValue,
        shouldSearchApi,
        valueKey,
    ]);

    const displayedOptions = useMemo(() => {
        if (shouldSearchApi) return options;

        return filterOptions(options, searchQuery);
    }, [options, searchQuery, shouldSearchApi]);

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
        <div ref={wrapperRef} className={`relative w-full ${className}`}>
            <button
                type="button"
                className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-left text-sm ${
                    disabled
                        ? "cursor-not-allowed bg-gray-50 text-gray-400"
                        : "bg-white text-gray-800"
                } ${triggerClassName}`}
                onClick={() => {
                    if (disabled) return;
                    if (!isOpen && portal) updateDropdownPosition();
                    setIsOpen((current) => !current);
                }}
                disabled={disabled}
                title={selectedOption?.label || placeholder}
            >
                <span className={selectedOption ? "truncate" : "truncate text-gray-400"}>
                    {selectedOption?.label || placeholder}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-gray-400">
                    {isLoading ? <Loader2 size={15} className="animate-spin" /> : null}
                    {clearable && selectedValue && !disabled ? (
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
                        {isLoading ? (
                            <div className="px-3 py-4 text-center text-sm text-gray-400">
                                {loadingText}
                            </div>
                        ) : displayedOptions.length ? (
                            displayedOptions.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    className={`flex w-full cursor-pointer items-center gap-2 border-b border-gray-100 px-3 py-2 text-left text-sm hover:bg-blue-50 ${
                                        option.value === selectedValue
                                            ? "bg-blue-50 text-blue-700"
                                            : "text-gray-700"
                                    }`}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => handleSelect(option)}
                                    title={option.label}
                                >
                                    {option.image ? (
                                        <img
                                            src={option.image}
                                            alt=""
                                            className="h-4 w-6 shrink-0 rounded border object-cover"
                                            loading="lazy"
                                        />
                                    ) : null}
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate">{option.label}</span>
                                        {option.description ? (
                                            <span className="block truncate text-xs text-gray-400">
                                                {option.description}
                                            </span>
                                        ) : null}
                                    </span>
                                    {option.value === selectedValue ? (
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
            className={`${portal && position ? "pointer-events-auto" : "absolute left-0 right-0 z-9999 mt-1"} overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg`}
        >
            {children}
        </div>
    );

    return portal && position && portalTarget && typeof document !== "undefined"
        ? createPortal(dropdown, portalTarget)
        : dropdown;
}

function toSelectOption(item, { valueKey, labelKey, descriptionKey }) {
    return {
        value: String(item?.[valueKey] ?? ""),
        label: String(item?.[labelKey] ?? item?.name ?? item?.title ?? item?.label ?? ""),
        description: descriptionKey
            ? item?.[descriptionKey]
            : item?.location || item?.address || item?.slug || "",
        image: item?.image,
        searchText: item?.searchText,
        raw: item,
    };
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
    }));
}

function filterOptions(options, searchQuery) {
    const trimmedSearch = searchQuery.trim().toLowerCase();

    if (!trimmedSearch) return options;

    return options.filter((option) => {
        const searchableText = [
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

        return searchableText.includes(trimmedSearch);
    });
}

function mergeUniqueOptions(currentOptions = [], nextOptions = []) {
    const seen = new Set();
    const options = [];

    [...currentOptions, ...nextOptions].forEach((option) => {
        const value = String(option?.value ?? "");

        if (!option || seen.has(value)) {
            return;
        }

        seen.add(value);
        options.push(option);
    });

    return options;
}

export default memo(AsyncSearchableSelect);
