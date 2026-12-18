import { Check, PauseCircle, Pencil, PlayCircle, RefreshCw, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import CommonInput from "@backend/components/input/CommonInput";
import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import CommonModal from "@backend/components/modal/CommonModal";
import PageTitle from "@backend/components/PageTitle";
import ProductThumbnail from "@backend/components/ProductThumbnail";
import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableMoreButton } from "@backend/components/ui/buttons";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";
import useCan from "@backend/hooks/useCan";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import OfferProductRuleHint from "@module/OffersPromotions/Resources/js/shared/components/OfferProductRuleHint";
import {
    currentUnitPrice,
    pricePreview,
    validateOfferProductEntry,
} from "@module/OffersPromotions/Resources/js/shared/utils/offerProductPricing";

import { offerService } from "../../services/offerService";
import BulkOfferProducts from "./BulkOfferProducts";

const base = "/admin/offers-promotions/offers";
const statusStyles = {
    pending: "bg-blue-50 text-blue-700 ring-blue-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    paused: "bg-amber-50 text-amber-700 ring-amber-200",
    rejected: "bg-red-50 text-red-700 ring-red-200",
};
const statusLabels = {
    pending: "Pending",
    approved: "Approved",
    paused: "Paused",
    rejected: "Rejected",
};
const blankEntry = {
    product_id: null,
    variant_id: null,
    offer_price: "",
    discount_percentage: "",
    offer_quantity: "",
    per_customer_limit: "",
};
const entryFromItem = (item) => ({
    product_id: item.product_id,
    variant_id: item.variant_id || null,
    offer_price: item.offer_price || "",
    discount_percentage: item.discount_percentage || "",
    offer_quantity: item.offer_quantity || "",
    per_customer_limit: item.per_customer_limit || "",
});

function OfferProductPricingCells({ offer, item }) {
    const source = item.variant || item.product;
    const current = currentUnitPrice(source);
    let price = null;

    if (["price_range", "discount_range", "fixed_price"].includes(offer?.pricing_mode)) {
        price = pricePreview(offer, source, item)?.price ?? null;
    } else if (offer?.benefit_type === "percentage_discount") {
        price = current * (1 - Number(offer.discount_value) / 100);
    } else if (offer?.benefit_type === "flat_discount") {
        price = Math.max(0, current - Number(offer.discount_value));
    }

    const saving = price === null ? null : Math.max(0, current - price);
    const percent = saving !== null && current > 0 ? (saving / current) * 100 : null;

    return (
        <>
            <td className="p-4">{formatCurrency(current)}</td>
            <td className="p-4">{price === null ? "Rule based" : formatCurrency(price)}</td>
            <td className="p-4">
                {percent === null ? (
                    "—"
                ) : (
                    <>
                        <span>{Math.round(percent * 100) / 100}%</span>
                        <p className="text-xs text-slate-500">Save {formatCurrency(saving)}</p>
                    </>
                )}
            </td>
        </>
    );
}

export default function OfferProductEntries({
    embedded = false,
    onChanged,
    initialStatus = "",
    sellerId = null,
    onClearSeller,
    addProductRequest = 0,
}) {
    const { id } = useParams();
    const can = useCan();
    const canEdit = can("offers-promotions-offers-edit");
    const confirm = useConfirmAlertModalHook();
    const [offer, setOffer] = useState(null);
    const [filters, setFilters] = useState({ search: "", status: initialStatus });
    const [query, setQuery] = useState({ search: "", status: initialStatus });
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    const [editingItem, setEditingItem] = useState(null);
    const [editEntry, setEditEntry] = useState(blankEntry);
    const [editErrors, setEditErrors] = useState({});
    const [limitOverrideOpen, setLimitOverrideOpen] = useState(false);
    const [rejectingItem, setRejectingItem] = useState(null);
    const [rejectionReason, setRejectionReason] = useState("");
    const [rejectionError, setRejectionError] = useState("");
    const selection = useBulkSelection(result.items);

    useEffect(() => {
        let active = true;
        offerService
            .show(id)
            .then(({ data }) => active && setOffer(data.data))
            .catch(() => active && setError("Unable to load this offer."));
        return () => {
            active = false;
        };
    }, [id, revision]);

    useEffect(() => {
        let active = true;
        setLoading(true);
        offerService
            .items(id, {
                search: query.search,
                status: query.status,
                seller_id: sellerId || undefined,
                cursor,
                per_page: 20,
            })
            .then(({ data }) => {
                if (!active) return;
                setResult((current) => ({
                    items: cursor ? [...current.items, ...data.data.items] : data.data.items,
                    meta: data.data.meta,
                }));
            })
            .catch(() => active && setError("Unable to load offer products."))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [id, query, sellerId, cursor, revision]);

    const reload = () => {
        setCursor(null);
        setRevision((value) => value + 1);
        onChanged?.();
    };
    const openEdit = (item) => {
        setEditingItem(item);
        setEditEntry(entryFromItem(item));
        setEditErrors({});
        setLimitOverrideOpen(Boolean(item.per_customer_limit));
    };
    const closeEdit = () => {
        if (saving) return;
        setEditingItem(null);
        setEditEntry(blankEntry);
        setEditErrors({});
        setLimitOverrideOpen(false);
    };
    const submitEdit = async (event) => {
        event.preventDefault();
        setEditErrors({});
        const validation = validateOfferProductEntry(
            offer,
            editingItem?.variant || editingItem?.product,
            editEntry
        );
        if (Object.keys(validation).length) {
            setEditErrors(
                Object.fromEntries(
                    Object.entries(validation).map(([field, message]) => [field, [message]])
                )
            );
            return;
        }
        setSaving(true);
        try {
            await offerService.saveItem(id, {
                product_id: editEntry.product_id,
                variant_id: editEntry.variant_id || null,
                offer_price: offer.pricing_mode === "price_range" ? editEntry.offer_price : null,
                discount_percentage:
                    offer.pricing_mode === "discount_range" ? editEntry.discount_percentage : null,
                offer_quantity: editEntry.offer_quantity || null,
                per_customer_limit: editEntry.per_customer_limit || null,
            });
            toastNotify.success("Offer product updated.");
            setEditingItem(null);
            setEditEntry(blankEntry);
            setLimitOverrideOpen(false);
            reload();
        } catch (requestError) {
            const errors = requestError.response?.data?.errors || {};
            setEditErrors(errors);
            toastNotify.error(
                Object.values(errors).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to update product."
            );
        } finally {
            setSaving(false);
        }
    };
    const remove = async (item) => {
        const accepted = await confirm.configAlertModal({
            title: "Remove offer product?",
            message: `Remove ${item.product?.title || "this product"} from this offer?`,
            confirmText: "Remove",
            type: "danger",
        });
        if (!accepted) return;
        try {
            await offerService.removeItem(id, item.id);
            toastNotify.success("Product removed from offer.");
            reload();
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Unable to remove product.");
        } finally {
            confirm.handleAlertClose();
        }
    };
    const review = async (item, nextStatus, reason = null) => {
        setSaving(true);
        try {
            await offerService.reviewItem(id, item.id, nextStatus, reason);
            toastNotify.success(
                {
                    approved: "Offer product activated.",
                    paused: "Offer product paused.",
                    rejected: "Seller product rejected.",
                }[nextStatus]
            );
            if (nextStatus === "rejected") {
                setRejectingItem(null);
                setRejectionReason("");
                setRejectionError("");
            }
            reload();
        } catch (requestError) {
            if (nextStatus === "rejected") {
                setRejectionError(requestError.response?.data?.errors?.rejection_reason?.[0] || "");
            }
            toastNotify.error(
                Object.values(requestError.response?.data?.errors || {}).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to review this product."
            );
        } finally {
            setSaving(false);
        }
    };
    const openReject = (item) => {
        setRejectingItem(item);
        setRejectionReason("");
        setRejectionError("");
    };
    const closeReject = () => {
        if (saving) return;
        setRejectingItem(null);
        setRejectionReason("");
        setRejectionError("");
    };
    const submitReject = (event) => {
        event.preventDefault();
        const reason = rejectionReason.trim();
        if (!reason) {
            setRejectionError("Explain what the seller needs to fix.");
            return;
        }
        review(rejectingItem, "rejected", reason);
    };
    const executeBulkAction = async ({ selectedIds, values, action }) => {
        setSaving(true);
        try {
            const response =
                action.key === "remove"
                    ? await offerService.bulkRemoveItems(id, selectedIds)
                    : await offerService.bulkReviewItems(
                          id,
                          selectedIds,
                          values.action,
                          values.rejection_reason?.trim() || null
                      );
            selection.clearSelection();
            reload();
            toastNotify.success(response.data?.message || "Offer products updated.");
        } catch (requestError) {
            toastNotify.error(
                Object.values(requestError.response?.data?.errors || {}).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to update selected products."
            );
            throw requestError;
        } finally {
            setSaving(false);
        }
    };
    const bulkActions = [
        {
            key: "change_status",
            label: "Change status",
            dialogTitle: "Change offer product status",
            icon: RefreshCw,
            permission: "offers-promotions-offers-edit",
            confirm: (count) =>
                `Choose the new status for ${count} selected offer product${count === 1 ? "" : "s"}.`,
            confirmLabel: "Update status",
            fields: [
                {
                    name: "action",
                    type: "select",
                    label: "Action",
                    placeholder: "Select action",
                    required: true,
                    options: [
                        { value: "approve", label: "Approve" },
                        { value: "pause", label: "Pause" },
                        { value: "resume", label: "Resume" },
                        { value: "reject", label: "Reject" },
                    ],
                    helpText: (values) =>
                        ({
                            approve:
                                "Only pending products will be approved. All other statuses will be skipped.",
                            pause: "Only approved products will be paused. Pending, paused and rejected products will be skipped.",
                            resume: "Only paused products will be resumed. All other statuses will be skipped.",
                            reject:
                                "Only pending products will be rejected. All other statuses will be skipped.",
                        })[values.action] ||
                        "Only products eligible for the selected action will change; the rest will be skipped.",
                },
                {
                    name: "rejection_reason",
                    type: "textarea",
                    label: "Rejection reason",
                    placeholder: "Explain what the sellers need to fix.",
                    rows: 4,
                    required: true,
                    visible: (values) => values.action === "reject",
                    helpText:
                        "The same reason will be sent to every eligible pending product.",
                },
            ],
            handler: executeBulkAction,
        },
        {
            key: "remove",
            label: "Remove",
            dialogTitle: "Remove selected offer products",
            icon: Trash2,
            variant: "danger",
            permission: "offers-promotions-offers-edit",
            confirm: (count) =>
                `Remove ${count} selected product${count === 1 ? "" : "s"} from this offer? Products already used by an order will be disabled instead of deleted.`,
            confirmLabel: "Remove selected",
            handler: executeBulkAction,
        },
    ];
    const activate = async () => {
        setSaving(true);
        try {
            await offerService.updateStatus(id, "active");
            toastNotify.success("Offer activated.");
            reload();
        } catch (requestError) {
            toastNotify.error(
                Object.values(requestError.response?.data?.errors || {}).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to activate offer."
            );
        } finally {
            setSaving(false);
        }
    };
    const applySearch = (next = filters) => {
        setCursor(null);
        setQuery({
            search: String(next.search || "").trim(),
            status: next.status || "",
        });
    };
    const editPriceSource = editingItem?.variant || editingItem?.product;
    const editPreview = editingItem ? pricePreview(offer, editPriceSource, editEntry) : null;
    const editValidation = validateOfferProductEntry(offer, editPriceSource, editEntry);
    const hasCurrentSalePrice =
        editPriceSource?.sale_price !== null &&
        Number(editPriceSource?.sale_price) < Number(editPriceSource?.regular_price);

    return (
        <div className={embedded ? "space-y-5" : "mx-auto max-w-6xl space-y-5"}>
            {!embedded ? <PageTitle title="Offer Products" /> : null}
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    {embedded ? (
                        <h2 className="text-lg font-semibold text-slate-900">Products & prices</h2>
                    ) : (
                        <h1 className="text-2xl font-bold text-slate-900">Products & prices</h1>
                    )}
                    <p className="mt-1 text-sm text-slate-500">
                        {embedded
                            ? "Add or review the products included in this offer."
                            : `${offer?.name || "Loading offer…"} · ${offer?.status || ""}`}
                    </p>
                </div>
                <div className="flex gap-2">
                    {!embedded && canEdit ? (
                        <Button variant="outline" asChild>
                            <Link to={`${base}/${id}/edit`}>Edit rules</Link>
                        </Button>
                    ) : null}
                    {["draft", "paused"].includes(offer?.status) &&
                    offer?.participation_required &&
                    canEdit &&
                    !embedded ? (
                        <Button type="button" disabled={saving} onClick={activate}>
                            Activate offer
                        </Button>
                    ) : null}
                </div>
            </div>

            {error ? (
                <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
                    {error}
                </p>
            ) : null}
            {offer?.status === "paused" && offer.participation_required ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    This offer is paused. Review and save any pending products, then activate it.
                </p>
            ) : null}
            {offer?.status === "draft" && offer.participation_required ? (
                <p className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
                    Add products below, then activate the offer. Customers cannot see this draft.
                    {offer.benefit_type === "bundle_price" && offer.settings?.bundle_price
                        ? ` This bundle needs exactly ${offer.settings.minimum_products} different products.`
                        : ""}
                </p>
            ) : null}
            {offer && !offer.participation_required ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
                    {offer.pricing_mode === "fixed_price"
                        ? `The same ${formatCurrency(offer.fixed_offer_price)} offer price applies to eligible products when it is lower than their current price.`
                        : "This offer discounts eligible products automatically."}{" "}
                    To manage product-specific quantities, turn on individual products in the offer
                    rules.
                </div>
            ) : null}

            {offer?.participation_required && canEdit ? (
                <BulkOfferProducts
                    offer={offer}
                    onSaved={reload}
                    hideTrigger={embedded}
                    openRequest={addProductRequest}
                />
            ) : null}

            <div>
                {sellerId ? (
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                        <span>Showing products from the selected seller.</span>
                        <button
                            type="button"
                            className="font-medium text-blue-700 hover:underline"
                            onClick={onClearSeller}
                        >
                            Show all sellers
                        </button>
                    </div>
                ) : null}
                <div className="relative z-20">
                    <DataTableFilters
                        variant="compact"
                        title="Offer products"
                        fields={[
                            {
                                name: "search",
                                type: "search",
                                placeholder: "Search name or SKU…",
                                showInToolbar: true,
                            },
                            {
                                name: "status",
                                type: "select",
                                label: "Status",
                                placeholder: "All statuses",
                                showInToolbar: true,
                                options: [
                                    { value: "pending", label: "Pending review" },
                                    { value: "approved", label: "Approved" },
                                    { value: "paused", label: "Paused" },
                                    { value: "rejected", label: "Rejected" },
                                ],
                            },
                        ]}
                        filters={filters}
                        setFilters={setFilters}
                        manual={false}
                        onSearch={applySearch}
                        onReset={() => {
                            const reset = { search: "", status: "" };
                            setFilters(reset);
                            setQuery(reset);
                            setCursor(null);
                        }}
                        debounceMs={400}
                    />
                    {canEdit ? (
                        <BulkActions
                            actions={bulkActions}
                            selectedIds={selection.selectedIds}
                            onClear={selection.clearSelection}
                            onCompleted={selection.clearSelection}
                            can={can}
                            entityName="offer product"
                            entityNamePlural="offer products"
                            floating
                        />
                    ) : null}
                </div>
                <DataTable
                    className="rounded-b-xl rounded-t-none"
                    columns={[
                        "Product",
                        ...(offer?.seller_participation ? ["Seller"] : []),
                        "Current price",
                        "Offer price",
                        "Discount",
                        "Used / quantity",
                        "Status",
                        ...(canEdit ? ["Actions"] : []),
                    ]}
                    data={result.items}
                    loading={loading && !cursor}
                    selection={
                        canEdit
                            ? {
                                  ...selection,
                                  disabled: loading || saving,
                                  entityName: "offer product",
                                  selectAllLabel: "Select all offer products currently loaded",
                              }
                            : undefined
                    }
                    notFoundMessage="No products have joined this offer yet."
                    renderRow={(item) => (
                        <tr key={item.id} className="border-t border-slate-100 text-sm">
                            <td className="p-4">
                                <div className="flex items-center gap-3">
                                    <ProductThumbnail
                                        src={item.product?.thumbnail}
                                        alt={item.product?.title}
                                    />
                                    <div className="min-w-0">
                                        {can("ecommerce-products-edit") ? (
                                            <Link
                                                to={`/admin/ecommerce/products/${item.product_id}/edit`}
                                                title={`Open ${item.product?.title || "product"}`}
                                                className="font-semibold text-slate-900 hover:text-cPrimary700 hover:underline"
                                            >
                                                {item.product?.title}
                                            </Link>
                                        ) : (
                                            <strong>{item.product?.title}</strong>
                                        )}
                                    </div>
                                </div>
                            </td>
                            {offer?.seller_participation ? (
                                <td className="p-4">
                                    {item.seller_id && can("multi-vendor-sellers") ? (
                                        <Link
                                            to={`/admin/multi-vendor/sellers/${item.seller_id}/profile`}
                                            title={`Open ${item.seller_name || "seller"} profile`}
                                            className="font-medium text-slate-900 hover:text-cPrimary700 hover:underline"
                                        >
                                            {item.seller_name || "Seller"}
                                        </Link>
                                    ) : (
                                        item.seller_name || "Admin"
                                    )}
                                </td>
                            ) : null}
                            <OfferProductPricingCells offer={offer} item={item} />
                            <td className="p-4">
                                {item.offer_quantity
                                    ? `${item.used_quantity || 0} / ${item.offer_quantity}`
                                    : "Unlimited"}
                            </td>
                            <td className="p-4">
                                <span
                                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                                        statusStyles[item.status] ||
                                        "bg-slate-50 text-slate-700 ring-slate-200"
                                    }`}
                                >
                                    {statusLabels[item.status] || item.status}
                                </span>
                            </td>
                            {canEdit ? (
                                <td className="p-4">
                                    <div className="flex items-center justify-end gap-2">
                                        {item.status === "pending" ? (
                                            <div className="flex w-24 flex-col gap-1.5">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={saving}
                                                    className="h-7 w-full gap-1 px-2 text-xs shadow-none bg-emerald-600 hover:bg-emerald-700"
                                                    title="Approve offer product"
                                                    onClick={() => review(item, "approved")}
                                                >
                                                    <Check size={14} /> Approve
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={saving}
                                                    className="h-7 w-full gap-1 px-2 text-xs shadow-none text-red-600 hover:bg-red-50 hover:text-red-700"
                                                    title="Reject offer product"
                                                    onClick={() => openReject(item)}
                                                >
                                                    <X size={14} /> Reject
                                                </Button>
                                            </div>
                                        ) : null}
                                        {item.status === "approved" ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={saving}
                                                className="h-8 gap-1.5 px-2.5 text-amber-700"
                                                title="Pause offer product"
                                                onClick={() => review(item, "paused")}
                                            >
                                                <PauseCircle size={14} /> Pause
                                            </Button>
                                        ) : null}
                                        {item.status === "paused" ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={saving}
                                                className="h-8 gap-1.5 px-2.5 text-emerald-700"
                                                title="Resume offer product"
                                                onClick={() => review(item, "approved")}
                                            >
                                                <PlayCircle size={14} /> Resume
                                            </Button>
                                        ) : null}
                                        <CommonListDropdown
                                            button={
                                                <TableMoreButton title="More product actions" />
                                            }
                                            items={[
                                                {
                                                    label: "Edit",
                                                    iconComponent: <Pencil size={15} />,
                                                    onClick: () => openEdit(item),
                                                },
                                                {
                                                    label: "Remove",
                                                    iconComponent: <Trash2 size={15} />,
                                                    onClick: () => remove(item),
                                                    isRed: true,
                                                },
                                            ]}
                                        />
                                    </div>
                                </td>
                            ) : null}
                        </tr>
                    )}
                    footer={
                        <DataTablePagination
                            type="loadMoreButton"
                            meta={result.meta}
                            loading={loading}
                            hasMore={Boolean(result.meta?.next_cursor)}
                            loadMore={() => setCursor(result.meta.next_cursor)}
                        />
                    }
                />
            </div>
            <CommonModal
                isOpen={Boolean(editingItem)}
                onClose={closeEdit}
                title="Edit offer product"
                width="max-w-2xl"
                height="max-h-[75vh]"
            >
                {editingItem ? (
                    <form onSubmit={submitEdit} className="space-y-4 pt-4">
                        <div className="rounded-lg bg-slate-50 p-3 text-sm">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <p className="font-semibold text-slate-900">
                                        {editingItem.product?.title}
                                    </p>
                                    <p className="text-slate-500">
                                        {editingItem.variant?.sku ||
                                            editingItem.product?.sku ||
                                            "No SKU"}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs text-slate-500">Original price</p>
                                    <p className="font-semibold text-slate-900">
                                        {formatCurrency(editPriceSource?.regular_price || 0)}
                                    </p>
                                    {hasCurrentSalePrice ? (
                                        <p className="mt-1 text-xs text-slate-500">
                                            Current selling price:{" "}
                                            <span className="font-medium text-slate-700">
                                                {formatCurrency(editPriceSource.sale_price)}
                                            </span>
                                        </p>
                                    ) : null}
                                </div>
                            </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {offer?.pricing_mode === "price_range" ? (
                                <div>
                                    <CommonInput
                                        type="number"
                                        label="Offer price"
                                        name="edit_offer_price"
                                        required
                                        min={offer.minimum_offer_price}
                                        max={offer.maximum_offer_price}
                                        placeholder={`${offer.minimum_offer_price}–${offer.maximum_offer_price}`}
                                        value={editEntry.offer_price}
                                        error={Boolean(
                                            editValidation.offer_price ||
                                            editErrors.offer_price?.[0]
                                        )}
                                        errorMessage={
                                            editValidation.offer_price ||
                                            editErrors.offer_price?.[0]
                                        }
                                        onChange={(event) =>
                                            setEditEntry((current) => ({
                                                ...current,
                                                offer_price: event.target.value,
                                            }))
                                        }
                                    />
                                    <OfferProductRuleHint field="offer_price" offer={offer} />
                                </div>
                            ) : null}
                            {offer?.pricing_mode === "discount_range" ? (
                                <div>
                                    <CommonInput
                                        type="number"
                                        label="Offer discount (%)"
                                        name="edit_discount_percentage"
                                        required
                                        min={offer.settings?.minimum_seller_discount_percent}
                                        max={offer.settings?.maximum_seller_discount_percent}
                                        placeholder={`${offer.settings?.minimum_seller_discount_percent}%–${offer.settings?.maximum_seller_discount_percent}%`}
                                        value={editEntry.discount_percentage}
                                        error={Boolean(
                                            editValidation.discount_percentage ||
                                            editErrors.discount_percentage?.[0]
                                        )}
                                        errorMessage={
                                            editValidation.discount_percentage ||
                                            editErrors.discount_percentage?.[0]
                                        }
                                        onChange={(event) =>
                                            setEditEntry((current) => ({
                                                ...current,
                                                discount_percentage: event.target.value,
                                            }))
                                        }
                                    />
                                    <OfferProductRuleHint
                                        field="discount_percentage"
                                        offer={offer}
                                    />
                                </div>
                            ) : null}
                            <div>
                                <CommonInput
                                    type="number"
                                    label="Offer quantity (optional)"
                                    name="edit_offer_quantity"
                                    min={1}
                                    placeholder="Use available stock"
                                    value={editEntry.offer_quantity}
                                    error={Boolean(
                                        editValidation.offer_quantity ||
                                        editErrors.offer_quantity?.[0]
                                    )}
                                    errorMessage={
                                        editValidation.offer_quantity ||
                                        editErrors.offer_quantity?.[0]
                                    }
                                    onChange={(event) =>
                                        setEditEntry((current) => ({
                                            ...current,
                                            offer_quantity: event.target.value,
                                        }))
                                    }
                                />
                                <OfferProductRuleHint
                                    field="offer_quantity"
                                    offer={offer}
                                    source={editPriceSource}
                                />
                            </div>
                        </div>
                        <details
                            className="rounded-lg border border-slate-200 bg-slate-50"
                            open={limitOverrideOpen}
                            onToggle={(event) => setLimitOverrideOpen(event.currentTarget.open)}
                        >
                            <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-slate-700">
                                Advanced limit override
                            </summary>
                            <div className="border-t border-slate-200 bg-white p-4">
                                <CommonInput
                                    type="number"
                                    label="Customer limit for this product (optional)"
                                    name="edit_per_customer_limit"
                                    min={1}
                                    max={editEntry.offer_quantity || undefined}
                                    placeholder="Use offer-wide limit"
                                    value={editEntry.per_customer_limit}
                                    error={Boolean(
                                        editValidation.per_customer_limit ||
                                        editErrors.per_customer_limit?.[0]
                                    )}
                                    errorMessage={
                                        editValidation.per_customer_limit ||
                                        editErrors.per_customer_limit?.[0]
                                    }
                                    onChange={(event) =>
                                        setEditEntry((current) => ({
                                            ...current,
                                            per_customer_limit: event.target.value,
                                        }))
                                    }
                                />
                                <OfferProductRuleHint field="per_customer_limit" offer={offer} />
                            </div>
                        </details>
                        {editPreview ? (
                            <p
                                role={editPreview.error ? "alert" : undefined}
                                className={`rounded-lg p-3 text-sm ${
                                    editPreview.error
                                        ? "bg-red-50 text-red-700"
                                        : "bg-emerald-50 text-emerald-800"
                                }`}
                            >
                                {editPreview.error ||
                                    `Offer price: ${formatCurrency(editPreview.price)} · Save ${formatCurrency(editPreview.saving)} per item.`}
                            </p>
                        ) : null}
                        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={saving}
                                onClick={closeEdit}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    saving ||
                                    Boolean(editPreview?.error) ||
                                    Object.keys(editValidation).length > 0
                                }
                            >
                                {saving ? "Saving…" : "Save changes"}
                            </Button>
                        </div>
                    </form>
                ) : null}
            </CommonModal>
            <CommonModal
                isOpen={Boolean(rejectingItem)}
                onClose={closeReject}
                title="Reject seller product"
                width="max-w-lg"
            >
                {rejectingItem ? (
                    <form onSubmit={submitReject} className="space-y-4 pt-4">
                        <div className="rounded-lg bg-slate-50 p-3 text-sm">
                            <p className="font-semibold text-slate-900">
                                {rejectingItem.product?.title}
                            </p>
                            <p className="mt-1 text-slate-500">
                                The seller will see this reason and can update the submission.
                            </p>
                        </div>
                        <div>
                            <label
                                htmlFor="offer-product-rejection-reason"
                                className="mb-1.5 block text-sm font-medium text-slate-700"
                            >
                                Rejection reason <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                id="offer-product-rejection-reason"
                                rows={4}
                                maxLength={1000}
                                autoFocus
                                value={rejectionReason}
                                placeholder="Example: Offer price must be at least 15% below the current price."
                                className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
                                    rejectionError
                                        ? "border-red-400 bg-red-50 focus:ring-red-100"
                                        : "border-slate-200 focus:border-blue-500 focus:ring-blue-100"
                                }`}
                                onChange={(event) => {
                                    setRejectionReason(event.target.value);
                                    setRejectionError("");
                                }}
                            />
                            {rejectionError ? (
                                <p className="mt-1 text-xs text-red-500">{rejectionError}</p>
                            ) : (
                                <p className="mt-1 text-xs text-slate-500">
                                    Be specific so the seller can correct and resubmit quickly.
                                </p>
                            )}
                        </div>
                        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={saving}
                                onClick={closeReject}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={saving || !rejectionReason.trim()}
                            >
                                <X size={15} /> {saving ? "Rejectingâ€¦" : "Reject product"}
                            </Button>
                        </div>
                    </form>
                ) : null}
            </CommonModal>
            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
