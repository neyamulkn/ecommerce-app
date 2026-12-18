import { Edit, Loader2, Plus, Search, Trash2, UsersRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { b2bWholesaleService } from "../services/b2bWholesaleService";
import B2BCustomerGroupFormModal from "./B2BCustomerGroupFormModal";

const inputClass =
    "min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";
const emptyMeta = { current_page: 1, last_page: 1, total: 0, from: 0, to: 0 };

export default function B2BCustomerGroupManager() {
    const [items, setItems] = useState([]);
    const [filters, setFilters] = useState({ search: "", status: "", per_page: 15 });
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState(emptyMeta);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [modal, setModal] = useState({ open: false, group: null });
    const confirmModal = useConfirmAlertModalHook();

    const load = useCallback(
        async (nextPage = page, nextFilters = filters) => {
            setLoading(true);
            try {
                const response = await b2bWholesaleService.groups({
                    page: nextPage,
                    ...nextFilters,
                });
                const payload = response.data?.data || {};
                setItems(payload.items || []);
                setMeta(payload.meta || emptyMeta);
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Failed to load groups.");
            } finally {
                setLoading(false);
            }
        },
        [page, filters]
    );

    useEffect(() => {
        load(page, filters);
    }, [page]);

    const applyFilters = (nextFilters) => {
        setFilters(nextFilters);
        if (page === 1) load(1, nextFilters);
        else setPage(1);
    };

    const submit = async (payload) => {
        setSaving(true);
        try {
            const response = modal.group
                ? await b2bWholesaleService.updateGroup(modal.group.id, payload)
                : await b2bWholesaleService.createGroup(payload);
            toastNotify.success(response.data?.message || "Customer group saved.");
            setModal({ open: false, group: null });
            await load(page, filters);
        } finally {
            setSaving(false);
        }
    };

    const remove = async (group) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete customer group?",
            message: `${group.name} will be deleted. Its ${group.customers_count || 0} assigned customers and their B2B profiles will be kept without a group.`,
            type: "danger",
            confirmText: "Delete group",
        });
        if (!confirmed) return;
        try {
            const response = await b2bWholesaleService.deleteGroup(group.id);
            toastNotify.success(response.data?.message || "Customer group deleted.");
            const nextPage = items.length === 1 && page > 1 ? page - 1 : page;
            if (nextPage !== page) setPage(nextPage);
            else await load(nextPage, filters);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete group.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                        Customer groups
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Organize B2B customers and reuse group pricing rules.
                    </p>
                </div>
                <Button
                    type="button"
                    className="gap-2"
                    onClick={() => setModal({ open: true, group: null })}
                >
                    <Plus size={16} /> Create group
                </Button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView">
                <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-[1fr_180px_auto] dark:border-slate-700">
                    <label className="relative">
                        <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                        <input
                            className={`${inputClass} w-full pl-9`}
                            value={filters.search}
                            onChange={(event) =>
                                setFilters((current) => ({
                                    ...current,
                                    search: event.target.value,
                                }))
                            }
                            onKeyDown={(event) => event.key === "Enter" && applyFilters(filters)}
                            placeholder="Search group name or description..."
                        />
                    </label>
                    <select
                        className={inputClass}
                        value={filters.status}
                        onChange={(event) =>
                            applyFilters({ ...filters, status: event.target.value })
                        }
                    >
                        <option value="">All statuses</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                    </select>
                    <Button type="button" variant="outline" onClick={() => applyFilters(filters)}>
                        Search
                    </Button>
                </div>

                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Group</TableHead>
                            <TableHead>Customers</TableHead>
                            <TableHead>Assignment</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={5} className="py-14 text-center">
                                    <Loader2 className="mx-auto size-5 animate-spin text-slate-400" />
                                </TableCell>
                            </TableRow>
                        ) : items.length ? (
                            items.map((group) => (
                                <TableRow key={group.id}>
                                    <TableCell>
                                        <p className="font-medium">{group.name}</p>
                                        <p className="max-w-md truncate text-xs text-slate-400">
                                            {group.description || "No description"}
                                        </p>
                                    </TableCell>
                                    <TableCell>{group.customers_count || 0}</TableCell>
                                    <TableCell>
                                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                                            {group.assignment_method === "automatic"
                                                ? "Automatic rules"
                                                : "Manual selection"}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <Status value={group.status} />
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex justify-end gap-1">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                title="Edit customer group"
                                                onClick={() => setModal({ open: true, group })}
                                            >
                                                <Edit size={15} />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                title="Delete customer group"
                                                className="text-red-600"
                                                onClick={() => remove(group)}
                                            >
                                                <Trash2 size={15} />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={5} className="py-14 text-center">
                                    <UsersRound className="mx-auto mb-2 size-8 text-slate-300" />
                                    <p className="text-sm text-slate-500">
                                        No customer groups found.
                                    </p>
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>

                <DataTablePagination
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={filters.per_page}
                    onPerPageChange={(value) =>
                        applyFilters({ ...filters, per_page: Number(value) || 15 })
                    }
                />
            </div>

            <B2BCustomerGroupFormModal
                open={modal.open}
                group={modal.group}
                saving={saving}
                onClose={() => setModal({ open: false, group: null })}
                onSubmit={submit}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function Status({ value }) {
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                value === "active"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
            }`}
        >
            {value === "active" ? "Active" : "Inactive"}
        </span>
    );
}
