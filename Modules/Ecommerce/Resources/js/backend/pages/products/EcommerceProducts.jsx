import {
    FilePenLine,
    Package,
    PackageCheck,
    RefreshCw,
    Trash2,
    TriangleAlert,
    Image,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import PageTitle from "@backend/components/PageTitle";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton, TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceProductService } from "../../services/ecommerceProductService";

const emptyMeta = { current_page: 1, last_page: 1, per_page: 15, total: 0, from: 0, to: 0 };
const defaultFilters = {
    search: "",
    status: "",
    product_type: "",
    category_id: "",
    brand: "",
    stock_status: "",
    sort_by: "",
    per_page: 15,
};
const imageUrl = (image) =>
    typeof image === "string" ? image : image?.thumb_url || image?.url || image?.path || "";

const titleCase = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

function StatCard({ icon: Icon, label, value, color = "slate", active, onClick }) {
    const colors = {
        slate: "bg-slate-50 text-slate-600 ring-slate-200",
        emerald: "bg-emerald-50 text-emerald-600 ring-emerald-200",
        amber: "bg-amber-50 text-amber-600 ring-amber-200",
        red: "bg-red-50 text-red-600 ring-red-200",
    };

    return (
        <button
            type="button"
            title={`Filter by ${label}`}
            aria-pressed={active}
            onClick={onClick}
            className="flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-cDarkCharcoal dark:bg-cDarkView"
        >
            <span
                className={`flex size-11 shrink-0 items-center justify-center rounded-xl ring-1 ${colors[color]}`}
            >
                <Icon className="size-5" />
            </span>
            <div>
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {value ?? "—"}
                </p>
            </div>
        </button>
    );
}

export default function EcommerceProducts() {
    const navigate = useNavigate();
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [products, setProducts] = useState([]);
    const [summary, setSummary] = useState(null);
    const [summaryLoading, setSummaryLoading] = useState(true);
    const [meta, setMeta] = useState(emptyMeta);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters);
    const [loading, setLoading] = useState(true);
    const selection = useBulkSelection(products);
    const columns = useMemo(
        () => [
            { key: "product", label: "Product", minWidth: "340px" },
            { key: "category", label: "Category", minWidth: "160px" },
            { key: "price", label: "Price", minWidth: "130px" },
            { key: "stock", label: "Stock", minWidth: "130px" },
            { key: "status", label: "Status", minWidth: "120px" },
            {
                key: "actions",
                label: "Actions",
                width: "150px",
                className: "text-center",
            },
        ],
        []
    );
    const filterFields = useMemo(
        () => [
            {
                name: "search",
                type: "search",
                placeholder: "Search title, SKU or slug…",
                showInToolbar: true,
            },
            {
                name: "category_id",
                type: "select",
                placeholder: "All Categories",
                options: (summary?.filter_options?.categories || []).map((item) => ({
                    value: item.id,
                    label: item.name,
                })),
            },
            {
                name: "brand",
                type: "select",
                placeholder: "All Brands",
                options: (summary?.filter_options?.brands || []).map((item) => ({
                    value: item,
                    label: item,
                })),
            },
            {
                name: "status",
                type: "select",
                placeholder: "All Status",
                options: ["published", "draft", "scheduled", "archived"].map((item) => ({
                    value: item,
                    label: titleCase(item),
                })),
            },
            {
                name: "product_type",
                type: "select",
                placeholder: "All Product Types",
                options: [
                    { value: "physical", label: "Physical" },
                    { value: "digital", label: "Digital" },
                ],
            },
            {
                name: "stock_status",
                type: "select",
                placeholder: "All Stock",
                options: [
                    { value: "in", label: "In stock" },
                    { value: "low", label: "Low stock" },
                    { value: "out", label: "Out of stock" },
                ],
            },
            {
                name: "sort_by",
                type: "select",
                placeholder: "Latest first",
                options: [{ value: "name", label: "Product name" }],
            },
        ],
        [summary?.filter_options]
    );
    const activeFilterCount = [
        filters.search,
        filters.status,
        filters.product_type,
        filters.category_id,
        filters.brand,
        filters.stock_status,
        filters.sort_by !== "latest" ? filters.sort_by : "",
    ].filter(Boolean).length;

    const loadProducts = async (nextFilters = filters) => {
        setLoading(true);
        try {
            const response = await ecommerceProductService.list({
                page,
                per_page: nextFilters.per_page,
                search: nextFilters.search || undefined,
                status: nextFilters.status || undefined,
                product_type: nextFilters.product_type || undefined,
                category_id: nextFilters.category_id || undefined,
                brand: nextFilters.brand || undefined,
                stock_status: nextFilters.stock_status || undefined,
                sort_by: nextFilters.sort_by || undefined,
            });
            setProducts(response.data?.data || []);
            setMeta(response.data?.meta || emptyMeta);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load products.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setSummaryLoading(true);
        ecommerceProductService
            .summary()
            .then((response) => setSummary(response.data?.data || null))
            .catch(() => toastNotify.error("Failed to load product summary."))
            .finally(() => setSummaryLoading(false));
    }, []);

    useEffect(() => {
        loadProducts();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    useEffect(() => {
        selection.clearSelection();
    }, [page, filters, selection.clearSelection]);

    useEffect(() => {
        if (!loading && page > meta.last_page && meta.last_page > 0) setPage(meta.last_page);
    }, [loading, meta.last_page, page]);

    const search = (nextFilters = filters) => {
        if (page === 1) loadProducts(nextFilters);
        else setPage(1);
    };

    const resetFilters = () => {
        setFilters(defaultFilters);
        search(defaultFilters);
    };

    const changePerPage = (value) => {
        const nextFilters = { ...filters, per_page: Number(value) || 15 };
        setFilters(nextFilters);
        search(nextFilters);
    };

    const applyQuickView = (quickView) => {
        const nextFilters = {
            ...defaultFilters,
            per_page: filters.per_page,
            status: ["published", "draft"].includes(quickView) ? quickView : "",
            stock_status: quickView === "low" ? "low" : "",
        };
        setFilters(nextFilters);
        search(nextFilters);
    };

    const refreshSummary = () =>
        ecommerceProductService
            .summary()
            .then((response) => setSummary(response.data?.data || null))
            .catch(() => {});

    const remove = async (product) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete product",
            message: `Delete “${product.title}”?`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        try {
            await ecommerceProductService.destroy(product.id);
            toastNotify.success("Product deleted successfully.");
            const targetPage = products.length === 1 && page > 1 ? page - 1 : page;
            selection.clearSelection();
            if (targetPage !== page) setPage(targetPage);
            else await loadProducts();
            refreshSummary();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete product.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const executeBulkAction = async ({ selectedIds, values, action }) => {
        try {
            const response =
                action.key === "delete"
                    ? await ecommerceProductService.bulkDelete(selectedIds)
                    : await ecommerceProductService.bulkStatus(selectedIds, values.status);
            const targetPage =
                action.key === "delete" && selectedIds.length >= products.length && page > 1
                    ? page - 1
                    : page;
            selection.clearSelection();
            if (targetPage !== page) setPage(targetPage);
            else await loadProducts();
            refreshSummary();
            toastNotify.success(response.data?.message || "Bulk action completed successfully.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk action failed.");
            throw error;
        }
    };

    const bulkActions = [
        {
            key: "change_status",
            label: "Change status",
            dialogTitle: "Change product status",
            icon: RefreshCw,
            permission: "ecommerce-products-edit",
            confirm: (count) =>
                `Choose the new status for ${count} selected product${count === 1 ? "" : "s"}.`,
            confirmLabel: "Update status",
            fields: [
                {
                    name: "status",
                    type: "select",
                    label: "New status",
                    placeholder: "Select status",
                    required: true,
                    options: ["published", "draft", "scheduled", "archived"].map((item) => ({
                        value: item,
                        label: titleCase(item),
                    })),
                },
            ],
            handler: executeBulkAction,
        },
        {
            key: "delete",
            label: "Delete",
            dialogTitle: "Delete selected products",
            icon: Trash2,
            variant: "danger",
            permission: "ecommerce-products-delete",
            confirm: (count) =>
                `Remove ${count} selected product${count === 1 ? "" : "s"} from active records?`,
            confirmLabel: "Delete selected",
            handler: executeBulkAction,
        },
    ];

    return (
        <div className="space-y-4">
            <PageTitle>Products</PageTitle>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Products</h1>
                    <p className="text-sm text-cTextLightGray">
                        Manage physical, digital and variable products
                    </p>
                </div>
                {can("ecommerce-products-create") ? (
                    <AddButton
                        type="button"
                        title="Add product"
                        onClick={() => navigate("/admin/ecommerce/products/create")}
                    >
                        Add Product
                    </AddButton>
                ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                    icon={Package}
                    label="Total Products"
                    value={summaryLoading ? "…" : summary?.total}
                    active={!filters.status && !filters.stock_status}
                    onClick={() => applyQuickView("")}
                />
                <StatCard
                    icon={PackageCheck}
                    label="Published"
                    value={summaryLoading ? "…" : summary?.published}
                    color="emerald"
                    active={filters.status === "published"}
                    onClick={() => applyQuickView("published")}
                />
                <StatCard
                    icon={FilePenLine}
                    label="Draft"
                    value={summaryLoading ? "…" : summary?.draft}
                    color="amber"
                    active={filters.status === "draft"}
                    onClick={() => applyQuickView("draft")}
                />
                <StatCard
                    icon={TriangleAlert}
                    label="Low Stock"
                    value={summaryLoading ? "…" : summary?.low_stock}
                    color="red"
                    active={filters.stock_status === "low"}
                    onClick={() => applyQuickView("low")}
                />
            </div>

            <div>
                <div className="relative z-20">
                    <DataTableFilters
                        variant="dropdown"
                        title={
                            <div className="flex items-center gap-3">
                                <div>
                                    <p className="text-sm font-semibold leading-5 text-slate-800">
                                        Product List
                                    </p>
                                    {activeFilterCount ? (
                                        <p className="text-xs font-normal leading-4 text-slate-500">
                                            {activeFilterCount}{" "}
                                            {activeFilterCount === 1 ? "filter" : "filters"} applied
                                        </p>
                                    ) : null}
                                </div>
                            </div>
                        }
                        fields={filterFields}
                        filters={filters}
                        setFilters={setFilters}
                        manual={false}
                        onSearch={search}
                        onReset={resetFilters}
                        debounceMs={500}
                    />
                    <BulkActions
                        actions={bulkActions}
                        selectedIds={selection.selectedIds}
                        onClear={selection.clearSelection}
                        onCompleted={selection.clearSelection}
                        can={can}
                        entityName="product"
                        floating
                    />
                </div>

                <div className="overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkView">
                    <DataTable
                        columns={columns}
                        data={products}
                        loading={loading}
                        className="border-0 shadow-none"
                        selection={{
                            ...selection,
                            disabled: loading,
                            entityName: "product",
                            selectAllLabel: "Select all products on this page",
                        }}
                        notFoundMessage={
                            <div>
                                <Package className="mx-auto mb-2 size-8 text-slate-300" />
                                <p className="text-sm text-slate-500">No products found.</p>
                                {can("ecommerce-products-create") ? (
                                    <button
                                        type="button"
                                        onClick={() => navigate("/admin/ecommerce/products/create")}
                                        className="mt-1 text-sm text-violet-600 hover:underline"
                                    >
                                        Add your first product
                                    </button>
                                ) : null}
                            </div>
                        }
                        renderRow={(product) => {
                            const thumbnail = imageUrl(product.thumbnail);
                            const variantCount = Number(product.variants_count || 0);
                            const stock = variantCount
                                ? Number(product.variant_stock || 0)
                                : Number(product.stock || 0);

                            return (
                                <DataTableRow
                                    key={product.id}
                                    data-state={
                                        selection.isSelected(product.id) ? "selected" : undefined
                                    }
                                    className="group hover:bg-slate-50/60 data-[state=selected]:bg-blue-50/60 dark:hover:bg-cDarkCharcoal"
                                >
                                    <DataTableCell>
                                        <div className="flex items-center gap-2">
                                            {thumbnail ? (
                                                <img
                                                    src={thumbnail}
                                                    alt=""
                                                    className="size-11 shrink-0 rounded-br8 object-cover"
                                                />
                                            ) : (
                                                <div className="flex size-11 shrink-0 items-center justify-center rounded-br8 bg-cGray50 text-xs text-cTextLightGray">
                                                    <Image size={25} />
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <button
                                                    type="button"
                                                    className="block max-w-72 truncate text-left font-semibold text-slate-900 hover:text-sky-600 hover:underline dark:text-white"
                                                    onClick={() =>
                                                        navigate(
                                                            product.product_structure === "bundle" ? `/admin/ecommerce/bundles/${product.id}/edit` : `/admin/ecommerce/products/${product.id}/edit`
                                                        )
                                                    }
                                                >
                                                    {product.title}
                                                </button>
                                                <p className="truncate text-xs text-cTextLightGray">
                                                    {product.sku || product.slug} ·{" "}
                                                    {titleCase(product.product_type)}
                                                </p>
                                            </div>
                                        </div>
                                    </DataTableCell>
                                    <DataTableCell>
                                        {product.categories?.primary?.name || "—"}
                                    </DataTableCell>
                                    <DataTableCell>
                                        {product.sale_price ? (
                                            <>
                                                <span className="font-semibold">
                                                    {product.sale_price}
                                                </span>
                                                <span className="ml-1 text-xs text-cTextLightGray line-through">
                                                    {product.regular_price}
                                                </span>
                                            </>
                                        ) : (
                                            product.regular_price
                                        )}
                                    </DataTableCell>
                                    <DataTableCell>
                                        <span
                                            className={
                                                stock <= 0
                                                    ? "font-semibold text-red-600"
                                                    : stock <=
                                                        Number(product.low_stock_threshold || 0)
                                                      ? "font-semibold text-amber-600"
                                                      : "text-slate-700 dark:text-slate-200"
                                            }
                                        >
                                            {stock}
                                        </span>
                                        {variantCount ? (
                                            <p className="text-xs text-cTextLightGray">
                                                Across {variantCount} variant
                                                {variantCount === 1 ? "" : "s"}
                                            </p>
                                        ) : null}
                                    </DataTableCell>
                                    <DataTableCell>
                                        <span
                                            className={`rounded-full px-2 py-1 text-xs font-medium ${product.status === "published" ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-600"}`}
                                        >
                                            {titleCase(product.status)}
                                        </span>
                                    </DataTableCell>
                                    <DataTableCell className="text-center">
                                        <div className="flex items-center justify-center gap-1.5">
                                            <TableViewButton
                                                asChild
                                                title="View storefront product"
                                            >
                                                <a
                                                    href={`/products/${product.slug}`}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    View
                                                </a>
                                            </TableViewButton>
                                            {can("ecommerce-products-edit") ||
                                            can("ecommerce-products-delete") ? (
                                                <CommonListDropdown
                                                    button={
                                                        <TableMoreButton title="More actions" />
                                                    }
                                                    position="bottom"
                                                    width="w-[170px]"
                                                    items={[
                                                        can("ecommerce-products-edit") && {
                                                            label: "Edit",
                                                            iconComponent: (
                                                                <FilePenLine size={15} />
                                                            ),
                                                            onClick: () =>
                                                                navigate(
                                                                    product.product_structure === "bundle" ? `/admin/ecommerce/bundles/${product.id}/edit` : `/admin/ecommerce/products/${product.id}/edit`
                                                                ),
                                                        },
                                                        can("ecommerce-products-delete") && {
                                                            label: "Delete",
                                                            iconComponent: <Trash2 size={15} />,
                                                            onClick: () => remove(product),
                                                            isRed: true,
                                                        },
                                                    ]}
                                                />
                                            ) : null}
                                        </div>
                                    </DataTableCell>
                                </DataTableRow>
                            );
                        }}
                    />
                    <DataTablePagination
                        type="paginate"
                        meta={meta}
                        page={page}
                        setPage={setPage}
                        loading={loading}
                        perPage={filters.per_page}
                        perPageOptions={[15, 25, 50, 100]}
                        onPerPageChange={changePerPage}
                    />
                </div>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
