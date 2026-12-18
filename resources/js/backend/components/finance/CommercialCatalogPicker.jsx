import { ArrowLeftRight, ChevronDown, ChevronLeft, Loader2, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import api from "@backend/api/axios";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { formatCurrency, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

export default function CommercialCatalogPicker({
    providers = [],
    endpoint,
    contextParams = {},
    contextLabel = "related record",
    currentSourceType,
    selectedTitle = "",
    currency = getDefaultCurrencyCode(),
    disabled = false,
    variant = "button",
    hasError = false,
    onSelect,
    onCustom,
    onCustomFocus,
}) {
    const isChange = Boolean(currentSourceType);
    const [open, setOpen] = useState(false);
    const [providerKey, setProviderKey] = useState("");
    const [search, setSearch] = useState("");
    const customTitle = search.trim();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [allCatalogItems, setAllCatalogItems] = useState([]);
    const [searchingAll, setSearchingAll] = useState(false);
    const searchRef = useRef(null);
    const customChosenRef = useRef(false);
    const contextKey = JSON.stringify(contextParams);
    const hasContext = Object.values(contextParams).some(Boolean);
    const contextProvider = hasContext && providers.length > 1
        ? { value: "__related_record__", label: `Use ${contextLabel} catalog` }
        : null;
    const catalogOptions = contextProvider ? [contextProvider, ...providers] : providers;
    const selectedProvider = catalogOptions.find((option) => option.value === providerKey);
    const visibleProviders = catalogOptions.filter((option) =>
        option.label.toLowerCase().includes(search.trim().toLowerCase())
    );

    useEffect(() => {
        if (!open || !providerKey || !endpoint) return;

        const controller = new AbortController();
        const timer = setTimeout(() => {
            setLoading(true);
            api.get(endpoint, {
                params: {
                    ...(providerKey === "__related_record__"
                        ? JSON.parse(contextKey)
                        : { module_key: providerKey }),
                    search,
                    limit: 30,
                },
                signal: controller.signal,
            }).then((response) => {
                if (!controller.signal.aborted) setItems(response.data?.data || []);
            }).catch((error) => {
                if (!controller.signal.aborted && error.code !== "ERR_CANCELED") setItems([]);
            }).finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        }, search ? 200 : 0);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [contextKey, endpoint, open, providerKey, search]);

    // Before a catalog is chosen, staff still expect typing a service name to find it.
    useEffect(() => {
        if (!open || providerKey || !endpoint || !customTitle) {
            setAllCatalogItems([]);
            setSearchingAll(false);
            return undefined;
        }

        const controller = new AbortController();
        setSearchingAll(true);
        const timer = setTimeout(() => {
            Promise.all(providers.map((provider) => api.get(endpoint, {
                params: { module_key: provider.value, search: customTitle, limit: 10 },
                signal: controller.signal,
            }).then((response) => (response.data?.data || []).map((item) => ({ ...item, catalogLabel: provider.label })))
                .catch(() => []))).then((results) => {
                if (controller.signal.aborted) return;
                setAllCatalogItems(results.flat());
                setSearchingAll(false);
            });
        }, 250);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [customTitle, endpoint, open, providerKey, providers]);

    useEffect(() => {
        if (!open) return;
        const frame = requestAnimationFrame(() => searchRef.current?.focus());
        return () => cancelAnimationFrame(frame);
    }, [open, providerKey]);

    const setMenuOpen = (nextOpen) => {
        if (nextOpen) {
            const currentProvider = providers.find((option) => option.source_type === currentSourceType);
            setProviderKey(currentProvider?.value || (providers.length === 1 ? providers[0].value : ""));
            setSearch("");
            setItems([]);
        }
        setOpen(nextOpen);
    };

    const renderItem = (item) => (
        <DropdownMenuItem key={`${item.source_type}:${item.value}`} onSelect={() => onSelect(item)}
            className="block rounded-none px-3 py-2 text-left text-slate-700 focus:bg-cPrimary50">
            <span className="block truncate font-medium">{item.label}</span>
            <span className="block truncate text-xs text-slate-400">
                <strong className="font-semibold text-slate-500">
                    {formatCurrency(item.unit_price, item.currency || currency)}
                </strong>
                {item.catalogLabel ? ` · ${item.catalogLabel}` : null}
                {item.description ? ` · ${item.description}` : null}
            </span>
        </DropdownMenuItem>
    );

    if (providers.length === 0) {
        return isChange ? null : (
            <button type="button" title="Add item" disabled={disabled} onClick={() => onCustom("")}
                className="inline-flex items-center gap-2 rounded-lg bg-cPrimary500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-cPrimary600 disabled:opacity-60">
                <Plus size={16} /> Add Item
            </button>
        );
    }

    return (
        <DropdownMenu open={open} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
                {isChange ? (
                    <button type="button" disabled={disabled} title={`Change item: ${selectedTitle}`} aria-label={`Change item: ${selectedTitle}`}
                        className={`group flex min-h-10 w-full items-center gap-2 rounded-md border bg-slate-50 px-2 py-2 text-left text-sm outline-none transition hover:border-cPrimary200 hover:bg-cPrimary50 focus-visible:ring-2 ${hasError ? "border-rose-300 focus-visible:ring-rose-500/20" : "border-slate-200 focus-visible:ring-cPrimary500/20"}`}>
                        <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{selectedTitle}</span>
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-cPrimary600 transition group-hover:border-cPrimary200">
                            <ArrowLeftRight size={15} />
                        </span>
                    </button>
                ) : variant === "field" ? (
                    <button type="button" disabled={disabled} title="Choose an item or service"
                        className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-md border bg-white px-2 py-2 text-left text-sm text-slate-500 outline-none transition hover:border-cPrimary200 focus-visible:ring-2 disabled:opacity-60 ${hasError ? "border-rose-300 focus-visible:ring-rose-500/20" : "border-slate-200 focus-visible:ring-cPrimary500/20"}`}>
                        <span className="truncate">Select item or service</span>
                        <ChevronDown size={15} className="shrink-0 text-slate-400" />
                    </button>
                ) : variant === "link" ? (
                    <button type="button" disabled={disabled} title="Choose from catalog"
                        className="mt-1 text-xs font-medium text-cPrimary600 hover:underline">
                        Choose from catalog
                    </button>
                ) : (
                    <button type="button" disabled={disabled} title="Add item"
                        className="inline-flex items-center gap-2 rounded-lg bg-cPrimary500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-cPrimary600 disabled:opacity-60">
                        <Plus size={16} /> Add Item <ChevronDown size={15} />
                    </button>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={6} className="w-80 max-w-[calc(100vw-2rem)] overflow-hidden p-0"
                onCloseAutoFocus={(event) => {
                    // The menu would hand focus back to its button; a new custom row wants it instead.
                    if (!customChosenRef.current) return;
                    customChosenRef.current = false;
                    event.preventDefault();
                    onCustomFocus?.();
                }}>
                {providerKey ? (
                    providers.length > 1 ? (
                        <DropdownMenuItem onSelect={(event) => {
                            event.preventDefault();
                            setProviderKey("");
                            setSearch("");
                            setItems([]);
                        }} className="rounded-none border-b border-slate-100 px-3 py-2 font-semibold text-slate-700">
                            <ChevronLeft size={16} /> {selectedProvider?.label || "Back to catalogs"}
                        </DropdownMenuItem>
                    ) : null
                ) : <div className="border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">{customTitle ? "Search results" : "Select catalog"}</div>}
                <label className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-slate-400">
                    <Search size={16} />
                    <input ref={searchRef} aria-label={providerKey ? "Search service items" : "Search all catalogs"}
                        className="min-w-0 flex-1 border-0 p-0 text-sm text-slate-700 outline-none"
                        placeholder={providerKey ? "Search service items..." : "Search all items..."}
                        value={search} onChange={(event) => setSearch(event.target.value)}
                        onKeyDown={(event) => event.stopPropagation()} />
                </label>
                <div className="max-h-64 overflow-y-auto py-1">
                    {providerKey ? (
                        loading ? <div className="flex justify-center py-4 text-slate-400"><Loader2 size={18} className="animate-spin" /></div>
                            : items.length ? items.map(renderItem)
                                : <p className="px-3 py-4 text-center text-sm text-slate-400">No service items found.</p>
                    ) : (
                        <>
                            {visibleProviders.map((option) => (
                                <DropdownMenuItem key={option.value} onSelect={(event) => {
                                    event.preventDefault();
                                    setProviderKey(option.value);
                                    setSearch("");
                                    setItems([]);
                                }} className="rounded-none px-3 py-2 text-slate-700 focus:bg-cPrimary50">
                                    {option.label}
                                </DropdownMenuItem>
                            ))}
                            {allCatalogItems.map(renderItem)}
                            {searchingAll ? <div className="flex justify-center py-4 text-slate-400"><Loader2 size={18} className="animate-spin" /></div> : null}
                            {!searchingAll && !visibleProviders.length && !allCatalogItems.length ? (
                                <p className="px-3 py-4 text-center text-sm text-slate-400">
                                    {!isChange && onCustom ? "Nothing found. You can add it as a custom item." : "Nothing found."}
                                </p>
                            ) : null}
                        </>
                    )}
                </div>
                {!isChange && onCustom ? (
                    <DropdownMenuItem onSelect={() => {
                        customChosenRef.current = true;
                        onCustom(customTitle);
                    }}
                        className="rounded-none border-t border-slate-100 px-3 py-2.5 font-semibold text-cPrimary600 focus:bg-cPrimary50">
                        <Plus size={16} className="shrink-0" />
                        <span className="min-w-0 truncate">{customTitle ? `Add "${customTitle}" as custom item` : "Add Custom Item"}</span>
                    </DropdownMenuItem>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
