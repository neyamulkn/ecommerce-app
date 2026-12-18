import { Copy, UsersRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import PageTitle from "@backend/components/PageTitle";
import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton, TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { customerAudienceService } from "@backend/services/customerAudienceService";
import { toastNotify } from "@backend/utils/toast";

import CustomerAudienceDialog from "./CustomerAudienceDialog";

const initialFilters = { search: "", type: "", status: "", per_page: 15 };

export default function CustomerAudiences() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(initialFilters);
    const [query, setQuery] = useState(initialFilters);
    const [page, setPage] = useState(1);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [metadata, setMetadata] = useState({ groups: [], presets: [] });
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [revision, setRevision] = useState(0);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const listResponse = await customerAudienceService.list({ ...query, page });
            setResult(listResponse.data.data);
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Unable to load customer audiences."
            );
        } finally {
            setLoading(false);
        }
    }, [query, page]);

    useEffect(() => {
        load();
    }, [load, revision]);

    useEffect(() => {
        customerAudienceService
            .metadata()
            .then((response) => setMetadata(response.data.data))
            .catch(() => toastNotify.error("Unable to load audience filter options."));
    }, []);

    const openCreate = () => {
        setEditing(null);
        setDialogOpen(true);
    };
    const openEdit = async (audience) => {
        try {
            const { data } = await customerAudienceService.show(audience.id);
            setEditing(data.data);
            setDialogOpen(true);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load this audience.");
        }
    };
    const applyFilters = (next = filters) => {
        setQuery({ ...next });
        setPage(1);
    };
    const resetFilters = () => {
        setFilters(initialFilters);
        applyFilters(initialFilters);
    };
    const changePerPage = (perPage) => {
        const next = { ...filters, per_page: Number(perPage) || 15 };
        setFilters(next);
        applyFilters(next);
    };

    const duplicate = async (audience) => {
        try {
            const { data: detailResponse } = await customerAudienceService.show(audience.id);
            const detail = detailResponse.data;
            await customerAudienceService.create({
                name: `${audience.name} (Copy)`,
                description: audience.description,
                type: detail.type || "dynamic",
                filters: detail.filters || {},
                member_ids: detail.member_ids || [],
                is_active: true,
            });
            toastNotify.success("Audience duplicated.");
            setRevision((value) => value + 1);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to duplicate audience.");
        }
    };

    const remove = async (audience) => {
        const accepted = await confirm.configAlertModal({
            title: "Delete customer audience?",
            message: `Delete “${audience.name}”? Customers themselves will not be deleted.`,
            confirmText: "Delete",
            type: "danger",
        });
        if (!accepted) return;
        try {
            await customerAudienceService.remove(audience.id);
            toastNotify.success("Customer audience deleted.");
            setRevision((value) => value + 1);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete audience.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    return (
        <div className="space-y-5">
            <PageTitle title="Customer Audiences" />
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Customer Audiences</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Reusable customer groups for coupons, offers and promotions.
                    </p>
                </div>
                {can("customer-audiences-create") ? (
                    <AddButton type="button" onClick={openCreate}>
                        Create Audience
                    </AddButton>
                ) : null}
            </div>

            <div>
                <DataTableFilters
                    variant="dropdown"
                    title={
                        <div className="flex items-center gap-3">
                            <span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                <UsersRound className="size-4" />
                            </span>
                            <div>
                                <p className="text-sm font-semibold text-slate-800">
                                    Audience List
                                </p>
                                <p className="text-xs font-normal text-slate-500">
                                    Reusable customer groups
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
                            placeholder: "Search audience name…",
                            showInToolbar: true,
                        },
                        {
                            name: "type",
                            label: "Audience type",
                            type: "select",
                            options: [
                                { value: "dynamic", label: "Dynamic" },
                                { value: "static", label: "Selected customers" },
                            ],
                        },
                        {
                            name: "status",
                            label: "Status",
                            type: "select",
                            options: [
                                { value: "active", label: "Active" },
                                { value: "archived", label: "Archived" },
                            ],
                        },
                    ]}
                />

                <DataTable
                    className="rounded-b-xl rounded-t-none"
                    columns={["Audience", "Type / conditions", "Customers", "Status", "Actions"]}
                    data={loading ? [] : result.items}
                    loading={loading}
                    notFoundMessage="No customer audiences found."
                    renderRow={(audience) => (
                        <tr key={audience.id} className="border-t border-slate-100">
                            <td className="p-4">
                                <div className="flex items-center gap-3">
                                    <span className="flex size-10 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                                        <UsersRound size={18} />
                                    </span>
                                    <div>
                                        <strong className="text-slate-900">{audience.name}</strong>
                                        <p className="max-w-sm truncate text-xs text-slate-500">
                                            {audience.description || "Reusable customer group"}
                                        </p>
                                    </div>
                                </div>
                            </td>
                            <td className="p-4 text-sm text-slate-600">
                                <span className="block font-medium capitalize text-slate-800">
                                    {audience.type === "static" ? "Selected customers" : "Dynamic"}
                                </span>
                                <span className="text-xs text-slate-500">
                                    {audience.type === "static"
                                        ? "Manual membership"
                                        : `${
                                              Object.keys(audience.filters || {}).filter(
                                                  (key) =>
                                                      !["source", "exclude_recipient_ids"].includes(
                                                          key
                                                      )
                                              ).length || "No"
                                          } conditions`}
                                </span>
                            </td>
                            <td className="p-4 font-semibold tabular-nums text-slate-800">
                                {Number(audience.estimated_count || 0).toLocaleString()}
                            </td>
                            <td className="p-4">
                                <span
                                    className={
                                        audience.is_active ? "text-emerald-600" : "text-slate-500"
                                    }
                                >
                                    {audience.is_active ? "Active" : "Archived"}
                                </span>
                            </td>
                            <td className="p-4">
                                <div className="flex items-center gap-2">
                                    {can("customer-audiences-edit") ? (
                                        <TableEditButton onClick={() => openEdit(audience)}>
                                            Edit
                                        </TableEditButton>
                                    ) : null}
                                    {can("customer-audiences-create") ? (
                                        <button
                                            type="button"
                                            title="Duplicate audience"
                                            className="text-slate-600"
                                            onClick={() => duplicate(audience)}
                                        >
                                            <Copy size={17} />
                                        </button>
                                    ) : null}
                                    {can("customer-audiences-delete") ? (
                                        <TableDeleteButton onClick={() => remove(audience)}>
                                            Delete
                                        </TableDeleteButton>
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

            <CustomerAudienceDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                audience={editing}
                metadata={metadata}
                onSaved={() => setRevision((value) => value + 1)}
            />
            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
