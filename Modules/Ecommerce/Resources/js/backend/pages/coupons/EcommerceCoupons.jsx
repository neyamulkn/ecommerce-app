import { Pencil, TicketPercent, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import { ToggleButton } from "@backend/components/input/toggle";
import PageTitle from "@backend/components/PageTitle";
import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton, TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceCouponService } from "../../services/ecommerceCouponService";
import CouponViewDialog from "./components/CouponViewDialog";

const base = "/admin/ecommerce/coupons";
const defaultFilters = () => ({ search: "", status: "", per_page: 15 });
const filterFields = [
    { name: "search", type: "search", placeholder: "Search code or name…", showInToolbar: true },
    {
        name: "status",
        type: "select",
        placeholder: "All statuses",
        options: [
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
        ],
    },
];

export default function EcommerceCoupons() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(defaultFilters);
    const [query, setQuery] = useState(defaultFilters);
    const [page, setPage] = useState(1);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    const [viewingCoupon, setViewingCoupon] = useState(null);
    const [updatingStatusId, setUpdatingStatusId] = useState(null);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        ecommerceCouponService
            .list({ ...query, page })
            .then(({ data }) => {
                if (active) setResult(data.data);
            })
            .catch(() => {
                if (active) setError("Unable to load coupons. Please retry.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [query, page, revision]);

    const applyFilters = (next = filters) => {
        setQuery({ ...next });
        setPage(1);
    };
    const resetFilters = () => {
        const next = defaultFilters();
        setFilters(next);
        applyFilters(next);
    };
    const changePerPage = (perPage) => {
        const next = { ...filters, per_page: Number(perPage) || 15 };
        setFilters(next);
        applyFilters(next);
    };
    const remove = async (coupon) => {
        const accepted = await confirm.configAlertModal({
            title: "Remove coupon?",
            message: `Remove “${coupon.code}”? Existing order discounts will not change.`,
            confirmText: "Remove",
            type: "danger",
        });
        if (!accepted) return;
        try {
            await ecommerceCouponService.remove(coupon.id);
            toastNotify.success("Coupon removed.");
            setRevision((value) => value + 1);
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Unable to remove coupon.");
        } finally {
            confirm.handleAlertClose();
        }
    };
    const updateStatus = async (coupon, isActive) => {
        const action = isActive ? "activate" : "deactivate";
        const accepted = await confirm.configAlertModal({
            title: `${isActive ? "Activate" : "Deactivate"} coupon?`,
            message: `${isActive ? "Activate" : "Deactivate"} “${coupon.code}”? ${
                isActive
                    ? "Eligible customers will be able to use it."
                    : "Customers will no longer be able to apply it to new orders."
            }`,
            confirmText: isActive ? "Activate" : "Deactivate",
            type: isActive ? "success" : "warning",
        });
        if (!accepted) return;

        setUpdatingStatusId(coupon.id);
        try {
            const { data } = await ecommerceCouponService.updateStatus(coupon.id, isActive);
            setResult((current) => ({
                ...current,
                items: current.items.map((item) =>
                    item.id === coupon.id ? { ...item, is_active: isActive } : item
                ),
            }));
            toastNotify.success(data.message || `Coupon ${action}d.`);
        } catch (requestError) {
            toastNotify.error(
                requestError.response?.data?.message || `Unable to ${action} coupon.`
            );
        } finally {
            setUpdatingStatusId(null);
            confirm.handleAlertClose();
        }
    };

    return (
        <div className="space-y-5">
            <PageTitle title="Coupons" />
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Coupons</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Give eligible customers a discount using a checkout code.
                    </p>
                </div>
                {can("ecommerce-coupons-create") && (
                    <AddButton asChild>
                        <Link to={`${base}/create`}>Create Coupon</Link>
                    </AddButton>
                )}
            </div>

            <div>
                <div className="relative z-20">
                    <DataTableFilters
                        variant="dropdown"
                        title={
                            <ListTitle icon={TicketPercent} label="Coupon List" filters={query} />
                        }
                        fields={filterFields}
                        filters={filters}
                        setFilters={setFilters}
                        manual={false}
                        onSearch={applyFilters}
                        onReset={resetFilters}
                        debounceMs={500}
                    />
                </div>

                {error && (
                    <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
                        {error}{" "}
                        <button
                            type="button"
                            onClick={() => setRevision((value) => value + 1)}
                            className="underline"
                        >
                            Retry
                        </button>
                    </div>
                )}

                <DataTable
                    className="rounded-b-xl rounded-t-none"
                    columns={[
                        "Coupon",
                        "Benefit",
                        "Usage",
                        { key: "status", label: "Status", width: "170px" },
                        {
                            key: "actions",
                            label: "Actions",
                            width: "150px",
                            className: "text-center",
                        },
                    ]}
                    data={result.items}
                    loading={loading}
                    notFoundMessage="No coupons found."
                    renderRow={(coupon) => (
                        <tr key={coupon.id} className="border-b common-border-color">
                            <td className="p-4">
                                <strong>{coupon.code}</strong>
                                <p className="text-sm text-slate-500">{coupon.name}</p>
                            </td>
                            <td className="p-4">
                                {coupon.type === "free_shipping"
                                    ? "Free shipping"
                                    : coupon.type === "percentage"
                                      ? `${coupon.value}%`
                                      : formatCurrency(coupon.value, coupon.currency)}
                            </td>
                            <td className="p-4 tabular-nums">
                                {coupon.used_count} / {coupon.usage_limit ?? "Unlimited"}
                            </td>
                            <td className="p-4">
                                {can("ecommerce-coupons-edit") ? (
                                    <ToggleButton
                                        isActive={Boolean(coupon.is_active)}
                                        size="sm"
                                        tooltip={false}
                                        activeLabel={couponStatus(coupon)}
                                        inactiveLabel="Inactive"
                                        tooltipText={`${coupon.is_active ? "Deactivate" : "Activate"} ${coupon.code}`}
                                        disabled={updatingStatusId === coupon.id}
                                        title={`${coupon.is_active ? "Deactivate" : "Activate"} ${coupon.code}`}
                                        onClick={(checked) => updateStatus(coupon, checked)}
                                    />
                                ) : (
                                    <StatusBadge coupon={coupon} />
                                )}
                            </td>
                            <td className="p-4 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                    <TableViewButton
                                        type="button"
                                        title="View coupon details"
                                        onClick={() => setViewingCoupon(coupon)}
                                    >
                                        View
                                    </TableViewButton>
                                    {can("ecommerce-coupons-edit") ||
                                    can("ecommerce-coupons-delete") ? (
                                        <CommonListDropdown
                                            button={<TableMoreButton title="More actions" />}
                                            position="bottom"
                                            width="w-[170px]"
                                            items={[
                                                can("ecommerce-coupons-edit") && {
                                                    label: "Edit",
                                                    iconComponent: <Pencil size={15} />,
                                                    href: `${base}/${coupon.id}/edit`,
                                                    target: "_self",
                                                },
                                                can("ecommerce-coupons-delete") && {
                                                    label: "Delete",
                                                    iconComponent: <Trash2 size={15} />,
                                                    onClick: () => remove(coupon),
                                                    isRed: true,
                                                },
                                            ]}
                                        />
                                    ) : null}
                                </div>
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
            <CouponViewDialog
                coupon={viewingCoupon}
                open={Boolean(viewingCoupon)}
                onOpenChange={(open) => !open && setViewingCoupon(null)}
            />
            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}

function couponBenefit(coupon) {
    if (coupon.type === "free_shipping") return "Free shipping";
    if (coupon.type === "percentage") return `${coupon.value}%`;

    return formatCurrency(coupon.value, coupon.currency);
}

function couponStatus(coupon) {
    if (!coupon.is_active) return "Inactive";
    if (coupon.ends_at && new Date(coupon.ends_at) < new Date()) return "Expired";
    if (coupon.starts_at && new Date(coupon.starts_at) > new Date()) return "Scheduled";

    return "Active";
}

function ListTitle({ icon: Icon, label, filters }) {
    const count = [filters.search, filters.status].filter(Boolean).length;
    return (
        <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <Icon className="size-4" />
            </span>
            <div>
                <p className="text-sm font-semibold text-slate-800">{label}</p>
                {count > 0 && (
                    <p className="text-xs font-normal text-slate-500">
                        {count} {count === 1 ? "filter" : "filters"} applied
                    </p>
                )}
            </div>
        </div>
    );
}

function StatusBadge({ coupon }) {
    const label = couponStatus(coupon);
    const color =
        label === "Active"
            ? "bg-emerald-100 text-emerald-700"
            : label === "Scheduled"
              ? "bg-blue-100 text-blue-700"
              : label === "Expired"
                ? "bg-amber-100 text-amber-700"
                : "bg-slate-100 text-slate-500";
    return (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>
            {label}
        </span>
    );
}
