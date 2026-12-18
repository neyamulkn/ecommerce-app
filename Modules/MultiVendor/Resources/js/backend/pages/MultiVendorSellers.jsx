import { Check, Eye, Pencil, Store, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton, TableMoreButton } from "@backend/components/ui/buttons";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { sellerService } from "../services/sellerService";

const base = "/admin/multi-vendor/sellers";
const initialFilters = { search: "", status: "", per_page: 20 };

export default function MultiVendorSellers() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(initialFilters);
    const [query, setQuery] = useState(initialFilters);
    const [cursor, setCursor] = useState(null);
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerService
            .list({ ...query, cursor })
            .then(({ data }) => {
                if (!active) return;
                const next = data.data || { items: [], meta: {} };
                setResult((current) => ({
                    items: cursor ? [...current.items, ...next.items] : next.items,
                    meta: next.meta,
                }));
            })
            .catch(() => active && setError("Unable to load sellers."))
            .finally(() => active && setLoading(false));

        return () => {
            active = false;
        };
    }, [query, cursor, revision]);

    const applyFilters = (next = filters) => {
        setQuery({ ...next });
        setCursor(null);
    };
    const changePerPage = (perPage) => {
        const next = { ...filters, per_page: Number(perPage) || 20 };
        setFilters(next);
        applyFilters(next);
    };
    const remove = async (seller) => {
        const accepted = await confirm.configAlertModal({
            title: "Remove seller?",
            message: `Remove “${seller.display_name}”? Sellers with assigned products cannot be removed.`,
            confirmText: "Remove",
            type: "danger",
        });
        if (!accepted) return;

        try {
            await sellerService.remove(seller.id);
            toastNotify.success("Seller removed.");
            setCursor(null);
            setRevision((current) => current + 1);
        } catch (requestError) {
            toastNotify.error(
                Object.values(requestError.response?.data?.errors || {}).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to remove seller."
            );
        } finally {
            confirm.handleAlertClose();
        }
    };

    const approve = async (seller) => {
        try {
            await sellerService.approve(seller.id);
            toastNotify.success("Seller approved.");
            setCursor(null);
            setRevision((current) => current + 1);
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Unable to approve seller.");
        }
    };

    return (
        <div className="space-y-5">
            <PageTitle title="Sellers" />
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Sellers</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Link an existing user or staff account to a seller profile.
                    </p>
                </div>
                {can("multi-vendor-sellers-create") ? (
                    <AddButton asChild>
                        <Link to={`${base}/create`}>Add seller</Link>
                    </AddButton>
                ) : null}
            </div>

            <DataTableFilters
                variant="dropdown"
                title="Seller list"
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={applyFilters}
                onReset={() => {
                    setFilters(initialFilters);
                    applyFilters(initialFilters);
                }}
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: "Search seller name...",
                        showInToolbar: true,
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        options: [
                            { value: "active", label: "Active" },
                            { value: "pending", label: "Pending approval" },
                            { value: "inactive", label: "Inactive" },
                        ],
                    },
                ]}
            />

            {error ? (
                <p className="rounded-lg bg-red-50 p-4 text-red-700" role="alert">
                    {error}{" "}
                    <button
                        type="button"
                        className="underline"
                        onClick={() => setRevision((value) => value + 1)}
                    >
                        Retry
                    </button>
                </p>
            ) : null}

            <DataTable
                columns={[
                    "Seller",
                    "Account",
                    "Contact",
                    "Status",
                    { key: "actions", label: "Actions", width: "110px" },
                ]}
                data={loading ? [] : result.items}
                loading={loading && !cursor}
                notFoundMessage="No sellers found. Add a seller to assign products."
                renderRow={(seller) => (
                    <tr key={seller.id} className="border-t border-slate-100">
                        <td className="p-4">
                            <Link
                                to={`${base}/${seller.id}/profile`}
                                title={`Open ${seller.display_name} profile`}
                                className="flex items-center gap-2 font-semibold text-slate-900 hover:text-cPrimary700 hover:underline"
                            >
                                <Store size={17} /> {seller.display_name}
                            </Link>
                            <span className="text-xs text-slate-500">/{seller.slug}</span>
                        </td>
                        <td className="p-4 text-sm">
                            {seller.user?.name || "—"}
                            <span className="block text-xs text-slate-500">
                                {seller.user?.email}
                            </span>
                        </td>
                        <td className="p-4 text-sm">
                            {seller.contact_email || seller.contact_phone || "—"}
                        </td>
                        <td className="p-4 text-sm capitalize">{seller.status}</td>
                        <td className="p-4">
                            {can("multi-vendor-sellers-edit") ||
                            can("multi-vendor-sellers-delete") ? (
                                <CommonListDropdown
                                    button={<TableMoreButton title="Seller actions" />}
                                    items={[
                                        {
                                            label: "View profile",
                                            iconComponent: <Eye size={15} />,
                                            href: `${base}/${seller.id}/profile`,
                                            target: "_self",
                                        },
                                        can("multi-vendor-sellers-edit") &&
                                            seller.status === "pending" && {
                                                label: "Approve",
                                                iconComponent: <Check size={15} />,
                                                onClick: () => approve(seller),
                                            },
                                        can("multi-vendor-sellers-edit") && {
                                            label: "Edit",
                                            iconComponent: <Pencil size={15} />,
                                            href: `${base}/${seller.id}/edit`,
                                            target: "_self",
                                        },
                                        can("multi-vendor-sellers-delete") && {
                                            label: "Delete",
                                            iconComponent: <Trash2 size={15} />,
                                            onClick: () => remove(seller),
                                            isRed: true,
                                        },
                                    ]}
                                />
                            ) : null}
                        </td>
                    </tr>
                )}
                footer={
                    <DataTablePagination
                        type="loadMoreButton"
                        meta={result.meta}
                        loading={loading}
                        hasMore={Boolean(result.meta?.next_cursor)}
                        loadMore={() => setCursor(result.meta.next_cursor)}
                        perPage={filters.per_page}
                        onPerPageChange={changePerPage}
                    />
                }
            />
            <ConfirmAlertModal {...confirm} />
        </div>
    );
}
