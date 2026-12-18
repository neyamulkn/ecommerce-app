import { PackageSearch, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import ProductThumbnail from "@backend/components/ProductThumbnail";
import { Button } from "@backend/components/ui/button";
import { AddButton } from "@backend/components/ui/buttons";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { ecommerceCouponService } from "../../../services/ecommerceCouponService";

const defaultFilters = () => ({ search: "", category_id: "" });

export default function CouponRecordPicker({
    type,
    name,
    required = false,
    value = [],
    onChange,
    error: validationError,
    dataService = ecommerceCouponService,
    requestData = {},
    maxSelected = 5000,
    description,
    renderSelectionReview,
    hideTrigger = false,
    openRequest = 0,
}) {
    const [open, setOpen] = useState(false);
    const [reviewing, setReviewing] = useState(false);
    const [selected, setSelected] = useState([]);
    const [filters, setFilters] = useState(defaultFilters);
    const [query, setQuery] = useState(defaultFilters);
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    const [categories, setCategories] = useState([]);
    const [categoriesLoaded, setCategoriesLoaded] = useState(false);
    const handledOpenRequest = useRef(0);
    const valueIds = JSON.stringify(value.map(Number));
    const requestDataKey = JSON.stringify(requestData);
    const Icon = type === "products" ? PackageSearch : Users;
    const singular = type === "products" ? "product" : "customer";

    const filterFields = useMemo(
        () => [
            {
                name: "search",
                type: "search",
                showInToolbar: true,
                placeholder:
                    type === "products"
                        ? "Search name, ID or SKU…"
                        : "Search name, ID, email, phone or code…",
            },
            ...(type === "products"
                ? [
                      {
                          name: "category_id",
                          type: "select",
                          placeholder: "All categories",
                          options: categories.map((category) => ({
                              value: String(category.id),
                              label: category.title,
                          })),
                      },
                  ]
                : []),
        ],
        [categories, type]
    );

    useEffect(() => {
        if (!open || type !== "products" || categoriesLoaded) return;

        let active = true;
        dataService
            .options({ type: "categories", search: "" })
            .then(({ data }) => {
                if (active) setCategories(data.data || []);
            })
            .finally(() => {
                if (active) setCategoriesLoaded(true);
            });

        return () => {
            active = false;
        };
    }, [categoriesLoaded, dataService, open, type]);

    useEffect(() => {
        if (!open || !reviewing) return;
        setSelected(JSON.parse(valueIds));
    }, [open, reviewing, valueIds]);

    useEffect(() => {
        if (!open) return;
        let active = true;
        setLoading(true);
        setError("");
        dataService
            .targets({
                type,
                search: query.search,
                category_id: type === "products" ? query.category_id : null,
                ...JSON.parse(requestDataKey),
                cursor,
            })
            .then(({ data }) => {
                if (!active) return;
                setResult((current) => ({
                    items: cursor ? [...current.items, ...data.data.items] : data.data.items,
                    meta: data.data.meta,
                }));
            })
            .catch(() => {
                if (active) setError(`Unable to load ${type}.`);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [open, type, query, cursor, retry, dataService, requestDataKey]);

    const applyFilters = (next = filters) => {
        setCursor(null);
        setQuery({ ...next });
    };
    const resetFilters = () => {
        const next = defaultFilters();
        setFilters(next);
        applyFilters(next);
    };
    const openPicker = () => {
        const next = defaultFilters();
        setSelected(value.map(Number));
        setReviewing(false);
        setFilters(next);
        setQuery(next);
        setCursor(null);
        setResult({ items: [], meta: {} });
        setOpen(true);
    };
    useEffect(() => {
        if (!openRequest || handledOpenRequest.current === openRequest) return;

        handledOpenRequest.current = openRequest;
        openPicker();
    }, [openRequest]);
    const closePicker = () => {
        setOpen(false);
        setReviewing(false);
    };
    const toggleOne = (id, checked) =>
        setSelected((current) => {
            if (!checked) return current.filter((item) => item !== id);
            return current.includes(id) || current.length >= maxSelected
                ? current
                : [...current, id];
        });
    const loadedIds = result.items.map((item) => item.id);
    const selectedLoadedCount = loadedIds.filter((id) => selected.includes(id)).length;
    const isPageSelected = loadedIds.length > 0 && selectedLoadedCount === loadedIds.length;
    const isPagePartiallySelected = selectedLoadedCount > 0 && !isPageSelected;
    const togglePage = (checked) =>
        setSelected((current) =>
            checked
                ? [...new Set([...current, ...loadedIds])].slice(0, maxSelected)
                : current.filter((id) => !loadedIds.includes(id))
        );

    return (
        <div>
            <input
                type="hidden"
                name={name}
                required={required}
                value={value.join(",")}
                data-label={type === "products" ? "Selected products" : "Selected customers"}
                readOnly
            />
            {!hideTrigger ? (
                <AddButton type="button" variant="outline" onClick={openPicker}>
                    {value.length ? `Manage ${value.length} selected ${type}` : `Select ${type}`}
                </AddButton>
            ) : null}
            {validationError && (
                <p role="alert" className="mt-2 text-sm text-red-600">
                    {validationError}
                </p>
            )}

            <Dialog
                open={open}
                onOpenChange={(nextOpen) => {
                    setOpen(nextOpen);
                    if (!nextOpen) setReviewing(false);
                }}
            >
                <DialogContent className="flex max-h-[92vh] w-[min(1050px,calc(100vw-2rem))] max-w-none flex-col overflow-hidden">
                    <DialogHeader>
                        <DialogTitle>
                            {reviewing ? `Set ${singular} details` : `Select ${type}`}
                        </DialogTitle>
                        {!reviewing ? (
                            <DialogDescription>
                                {description || (
                                    <>
                                        Search and select individual {type}. Use{" "}
                                        {type === "products" ? "collections" : "audiences"} for
                                        very large groups.
                                    </>
                                )}
                            </DialogDescription>
                        ) : null}
                    </DialogHeader>
                    {reviewing && renderSelectionReview ? (
                        renderSelectionReview({
                            selectedIds: selected,
                            onBack: () => setReviewing(false),
                            onClose: closePicker,
                        })
                    ) : (
                        <>
                            <div className="min-h-0 flex-1 overflow-y-auto">
                                <DataTableFilters
                                    variant="compact"
                                    title={
                                        <div className="flex items-center gap-3">
                                            <span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                                <Icon className="size-4" />
                                            </span>
                                            <div>
                                                <p className="text-sm font-semibold text-slate-800">
                                                    {type === "products" ? "Product" : "Customer"}{" "}
                                                    list
                                                </p>
                                                <p className="text-xs font-normal text-slate-500">
                                                    {selected.length} selected
                                                </p>
                                            </div>
                                        </div>
                                    }
                                    fields={filterFields}
                                    filters={filters}
                                    setFilters={setFilters}
                                    manual={false}
                                    onSearch={applyFilters}
                                    onReset={resetFilters}
                                    debounceMs={400}
                                />

                                {error && (
                                    <p
                                        role="alert"
                                        className="border-x border-red-200 bg-red-50 p-3 text-sm text-red-700"
                                    >
                                        {error}{" "}
                                        <button
                                            type="button"
                                            onClick={() => setRetry((current) => current + 1)}
                                            className="underline"
                                        >
                                            Retry
                                        </button>
                                    </p>
                                )}

                                <DataTable
                                    className="rounded-b-xl rounded-t-none"
                                    columns={
                                        type === "products"
                                            ? [
                                                  { key: "name", label: "Product" },
                                                  {
                                                      key: "category",
                                                      label: "Category",
                                                      width: "220px",
                                                  },
                                                  { key: "price", label: "Price", width: "160px" },
                                              ]
                                            : [
                                                  { key: "name", label: "Customer" },
                                                  {
                                                      key: "contact",
                                                      label: "Contact",
                                                      width: "280px",
                                                  },
                                              ]
                                    }
                                    data={result.items}
                                    loading={loading && !cursor}
                                    notFoundMessage={`No ${type} found.`}
                                    selection={{
                                        entityName: singular,
                                        isSelected: (id) => selected.includes(id),
                                        isPageSelected,
                                        isPagePartiallySelected,
                                        toggleOne,
                                        togglePage,
                                        disabled: loading,
                                        isRowDisabled: (record) =>
                                            selected.length >= maxSelected &&
                                            !selected.includes(record.id),
                                    }}
                                    renderRow={(record) => (
                                        <PickerRow key={record.id} record={record} type={type} />
                                    )}
                                    footer={
                                        <DataTablePagination
                                            type="loadMoreButton"
                                            meta={result.meta}
                                            loading={loading}
                                            hasMore={Boolean(result.meta?.next_cursor)}
                                            loadMore={() => setCursor(result.meta.next_cursor)}
                                            showTotal={false}
                                            showPerPage={false}
                                            className="justify-center"
                                        />
                                    }
                                />
                            </div>

                            <div className="flex items-center justify-between border-t pt-4">
                                <button
                                    type="button"
                                    onClick={() => setSelected([])}
                                    className="text-sm font-medium text-red-600"
                                >
                                    Clear selection
                                </button>
                                <div className="flex gap-2">
                                    <Button type="button" variant="outline" onClick={closePicker}>
                                        Cancel
                                    </Button>
                                    <Button
                                        type="button"
                                        disabled={!selected.length}
                                        onClick={() => {
                                            onChange(selected);
                                            if (renderSelectionReview) {
                                                setReviewing(true);
                                                return;
                                            }
                                            closePicker();
                                        }}
                                    >
                                        {renderSelectionReview ? "Continue" : "Use selection"} (
                                        {selected.length})
                                    </Button>
                                </div>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}

function PickerRow({ record, type, children }) {
    if (type === "customers") {
        return (
            <tr className="border-b common-border-color">
                {children}
                <td className="p-3">
                    <p className="font-medium text-slate-800">{record.title}</p>
                    {record.customer_code ? (
                        <p className="text-xs text-slate-500">{record.customer_code}</p>
                    ) : null}
                </td>
                <td className="p-3 text-sm text-slate-600">
                    <p>{record.email || "No email"}</p>
                    {record.phone ? <p className="text-xs text-slate-500">{record.phone}</p> : null}
                </td>
            </tr>
        );
    }

    const regularPrice = Number(record.regular_price);
    const salePrice = record.sale_price === null ? null : Number(record.sale_price);
    const hasSalePrice = Number.isFinite(salePrice) && salePrice >= 0 && salePrice < regularPrice;

    return (
        <tr className="border-b common-border-color">
            {children}
            <td className="p-3">
                <div className="flex items-center gap-3">
                    <ProductThumbnail src={record.thumbnail} alt={record.title} />
                    <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800">{record.title}</p>
                        {record.sku ? (
                            <p className="truncate text-xs text-slate-500">SKU: {record.sku}</p>
                        ) : null}
                    </div>
                </div>
            </td>
            <td className="p-3 text-sm text-slate-600">
                {record.category_name || "Uncategorized"}
            </td>
            <td className="p-3 text-sm">
                <span className="font-semibold text-slate-800">
                    {formatCurrency(hasSalePrice ? salePrice : regularPrice)}
                </span>
                {hasSalePrice ? (
                    <span className="ml-2 text-xs text-slate-400 line-through">
                        {formatCurrency(regularPrice)}
                    </span>
                ) : null}
            </td>
        </tr>
    );
}
