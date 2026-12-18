import { BadgePercent, Pencil, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import PageTitle from "@backend/components/PageTitle";
import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton, TableMoreButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { offerService } from "../../services/offerService";

const base = "/admin/offers-promotions/offers";
const defaultFilters = (benefitType = "") => ({
    search: "",
    benefit_type: benefitType,
    sale_mode: "",
    status: "",
    per_page: 15,
});
const statusClasses = {
    active: "bg-emerald-50 text-emerald-700",
    scheduled: "bg-blue-50 text-blue-700",
    ended: "bg-slate-100 text-slate-600",
    paused: "bg-amber-50 text-amber-700",
    draft: "bg-slate-100 text-slate-600",
};

export default function Offers() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [searchParams] = useSearchParams();
    const requestedType = searchParams.get("benefit_type") || "";
    const [metadata, setMetadata] = useState({ benefit_types: [], sale_modes: [], statuses: [] });
    const [filters, setFilters] = useState(() => defaultFilters(requestedType));
    const [query, setQuery] = useState(() => defaultFilters(requestedType));
    const [page, setPage] = useState(1);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        const next = defaultFilters(requestedType);
        setFilters(next);
        setQuery(next);
        setPage(1);
    }, [requestedType]);

    useEffect(() => {
        let active = true;
        offerService
            .metadata()
            .then(({ data }) => active && setMetadata(data.data))
            .catch(() => active && setError("Unable to load offer options."));
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        offerService
            .list({ ...query, page })
            .then(({ data }) => active && setResult(data.data))
            .catch(() => active && setError("Unable to load offers. Please retry."))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [query, page, revision]);

    const typeMap = useMemo(
        () => Object.fromEntries(metadata.benefit_types.map((type) => [type.value, type])),
        [metadata.benefit_types]
    );
    const selectedType = typeMap[requestedType];
    const title = selectedType?.plural_label || "All Offers";
    const applyFilters = (next = filters) => {
        setQuery({ ...next });
        setPage(1);
    };
    const resetFilters = () => {
        const next = defaultFilters(requestedType);
        setFilters(next);
        applyFilters(next);
    };
    const changePerPage = (perPage) => {
        const next = { ...filters, per_page: Number(perPage) || 15 };
        setFilters(next);
        applyFilters(next);
    };
    const remove = async (offer) => {
        const accepted = await confirm.configAlertModal({
            title: "Remove offer?",
            message: `Remove “${offer.name}”? This cannot be used for new purchases.`,
            confirmText: "Remove",
            type: "danger",
        });
        if (!accepted) return;
        try {
            await offerService.remove(offer.id);
            toastNotify.success("Offer removed.");
            setRevision((value) => value + 1);
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Unable to remove offer.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const createUrl = requestedType
        ? `${base}/create?benefit_type=${requestedType}`
        : `${base}/create`;

    return (
        <div className="space-y-5">
            <PageTitle title={title} />
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {selectedType?.description ||
                            "Manage every customer benefit from one consistent workspace."}
                    </p>
                </div>
                {can("offers-promotions-offers-create") ? (
                    <AddButton asChild>
                        <Link to={createUrl}>Create Offer</Link>
                    </AddButton>
                ) : null}
            </div>

            <div>
                <DataTableFilters
                    variant="dropdown"
                    title={
                        <div className="flex items-center gap-3">
                            <span className="flex size-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                <BadgePercent className="size-4" />
                            </span>
                            <div>
                                <p className="text-sm font-semibold text-slate-800">Offer list</p>
                                <p className="text-xs font-normal text-slate-500">
                                    One engine, organized by customer benefit
                                </p>
                            </div>
                        </div>
                    }
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    onSearch={applyFilters}
                    onReset={resetFilters}
                    debounceMs={500}
                    fields={[
                        {
                            name: "search",
                            type: "search",
                            placeholder: "Search offer name or slug…",
                            showInToolbar: true,
                        },
                        {
                            name: "benefit_type",
                            label: "Customer benefit",
                            type: "select",
                            options: metadata.benefit_types.map(({ value, label }) => ({
                                value,
                                label,
                            })),
                        },
                        {
                            name: "sale_mode",
                            label: "Offer type",
                            type: "select",
                            options: metadata.sale_modes || [],
                        },
                        {
                            name: "status",
                            label: "Status",
                            type: "select",
                            options: metadata.display_statuses || metadata.statuses,
                        },
                    ]}
                />

                {error ? (
                    <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
                        {error}{" "}
                        <button
                            type="button"
                            className="underline"
                            onClick={() => setRevision((value) => value + 1)}
                        >
                            Retry
                        </button>
                    </div>
                ) : null}

                <DataTable
                    className="rounded-b-xl rounded-t-none"
                    columns={[
                        "Offer",
                        "Type",
                        "Benefit",
                        "Products",
                        "Schedule",
                        "Status",
                        {
                            key: "actions",
                            label: "Actions",
                            width: "90px",
                            className: "text-center",
                        },
                    ]}
                    data={loading ? [] : result.items}
                    loading={loading}
                    notFoundMessage="No offers found."
                    renderRow={(offer) => (
                        <tr key={offer.id} className="border-t border-slate-100">
                            <td className="p-4">
                                <Link
                                    to={`${base}/${offer.id}`}
                                    className="font-semibold text-slate-900 hover:text-blue-600 hover:underline"
                                >
                                    {offer.name}
                                </Link>
                                <p className="text-xs text-slate-500">/{offer.slug}</p>
                            </td>
                            <td className="p-4">{offer.sale_mode_label || offer.sale_mode}</td>
                            <td className="p-4">{benefitLabel(offer)}</td>
                            <td className="p-4 text-sm">
                                {offer.participation_required ? (
                                    <>
                                        <span className="font-medium text-slate-900">
                                            {offer.product_count || 0} approved
                                        </span>
                                        {offer.pending_product_count ? (
                                            <Link
                                                className="block text-xs font-medium text-amber-700 hover:underline"
                                                to={`${base}/${offer.id}?tab=products`}
                                            >
                                                {offer.pending_product_count} pending
                                            </Link>
                                        ) : null}
                                    </>
                                ) : (
                                    <span className="text-slate-500">Rule based</span>
                                )}
                            </td>
                            <td className="p-4 text-sm text-slate-600">
                                <span className="block">
                                    {displayDate(offer.starts_at, "Starts now")}
                                </span>
                                <span className="block text-xs text-slate-400">
                                    {displayDate(offer.ends_at, "No end date")}
                                </span>
                            </td>
                            <td className="p-4">
                                <span
                                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusClasses[offer.display_status || offer.status] || statusClasses.draft}`}
                                >
                                    {offer.display_status || offer.status}
                                </span>
                            </td>
                            <td className="p-4 text-center">
                                <CommonListDropdown
                                    button={<TableMoreButton title="Offer actions" />}
                                    position="bottom"
                                    width="w-[170px]"
                                    items={[
                                        {
                                            label: "View details",
                                            href: `${base}/${offer.id}`,
                                            target: "_self",
                                        },
                                        can("offers-promotions-offers-edit") && {
                                            label: "Products & prices",
                                            iconComponent: <Pencil size={15} />,
                                            href: `${base}/${offer.id}?tab=products`,
                                            target: "_self",
                                        },
                                        can("offers-promotions-offers-edit") && {
                                            label: "Edit",
                                            iconComponent: <Pencil size={15} />,
                                            href: `${base}/${offer.id}/edit`,
                                            target: "_self",
                                        },
                                        can("offers-promotions-offers-delete") && {
                                            label: "Delete",
                                            iconComponent: <Trash2 size={15} />,
                                            onClick: () => remove(offer),
                                            isRed: true,
                                        },
                                    ]}
                                />
                            </td>
                        </tr>
                    )}
                    footer={
                        <DataTablePagination
                            meta={result.meta}
                            page={page}
                            setPage={setPage}
                            loading={loading}
                            perPage={filters.per_page}
                            onPerPageChange={changePerPage}
                        />
                    }
                />
            </div>

            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}

function displayDate(value, fallback) {
    return value ? formatDateTime(value) : fallback;
}

function benefitLabel(offer) {
    if (offer.benefit_type === "bundle_price" && offer.settings?.bundle_price) {
        return `${Number(offer.settings.minimum_products)} products for ${formatCurrency(offer.settings.bundle_price)}`;
    }
    if (offer.pricing_mode === "fixed_price") return formatCurrency(offer.fixed_offer_price);
    if (offer.pricing_mode === "price_range") {
        return `${formatCurrency(offer.minimum_offer_price)}–${formatCurrency(offer.maximum_offer_price)}`;
    }
    if (offer.pricing_mode === "discount_range") {
        return `${Number(offer.settings?.minimum_seller_discount_percent)}–${Number(offer.settings?.maximum_seller_discount_percent)}% off`;
    }
    return offer.discount_type === "percentage"
        ? `${Number(offer.discount_value)}% off`
        : `${formatCurrency(offer.discount_value)} off`;
}
