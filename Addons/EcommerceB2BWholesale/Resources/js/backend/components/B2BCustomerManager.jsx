import { Edit, Loader2, Plus, Search, Trash2, Users } from "lucide-react";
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
import B2BCustomerFormModal from "./B2BCustomerFormModal";

const inputClass =
    "min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";
const emptyMeta = { current_page: 1, last_page: 1, total: 0, from: 0, to: 0 };

export default function B2BCustomerManager() {
    const [items, setItems] = useState([]);
    const [options, setOptions] = useState({ groups: [], payment_terms: [], statuses: [] });
    const [filters, setFilters] = useState({
        search: "",
        status: "",
        customer_group_id: "",
        per_page: 15,
    });
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState(emptyMeta);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [modal, setModal] = useState({ open: false, profile: null });
    const confirmModal = useConfirmAlertModalHook();

    const load = useCallback(
        async (nextPage = page, nextFilters = filters) => {
            setLoading(true);
            try {
                const response = await b2bWholesaleService.customers({
                    page: nextPage,
                    ...nextFilters,
                });
                const payload = response.data?.data || {};
                setItems(payload.items || []);
                setMeta(payload.meta || emptyMeta);
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Failed to load B2B customers.");
            } finally {
                setLoading(false);
            }
        },
        [page, filters]
    );

    useEffect(() => {
        b2bWholesaleService
            .customerOptions()
            .then((response) =>
                setOptions(response.data?.data || { groups: [], payment_terms: [], statuses: [] })
            )
            .catch(() => toastNotify.error("Failed to load B2B customer options."));
    }, []);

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
            const response = modal.profile
                ? await b2bWholesaleService.updateCustomer(modal.profile.id, payload)
                : await b2bWholesaleService.createCustomer(payload);
            toastNotify.success(response.data?.message || "B2B customer saved.");
            setModal({ open: false, profile: null });
            await load(page, filters);
        } catch (error) {
            throw error;
        } finally {
            setSaving(false);
        }
    };

    const remove = async (profile) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Remove B2B access?",
            message: `${profile.customer?.name || "This customer"} will remain in Customer Management. Only the B2B profile will be removed.`,
            type: "danger",
            confirmText: "Remove access",
        });
        if (!confirmed) return;
        try {
            const response = await b2bWholesaleService.deleteCustomer(profile.id);
            toastNotify.success(response.data?.message || "B2B access removed.");
            await load(items.length === 1 && page > 1 ? page - 1 : page, filters);
            if (items.length === 1 && page > 1) setPage(page - 1);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to remove B2B access.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                        B2B customers
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Assign wholesale access to customers already in Customer Management.
                    </p>
                </div>
                <Button
                    type="button"
                    className="gap-2"
                    onClick={() => setModal({ open: true, profile: null })}
                >
                    <Plus size={16} /> Add B2B customer
                </Button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView">
                <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-[1fr_180px_180px_auto] dark:border-slate-700">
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
                            placeholder="Search company, customer, email or phone..."
                        />
                    </label>
                    <select
                        className={inputClass}
                        value={filters.customer_group_id}
                        onChange={(event) =>
                            applyFilters({ ...filters, customer_group_id: event.target.value })
                        }
                    >
                        <option value="">All groups</option>
                        {options.groups.map((group) => (
                            <option key={group.id} value={group.id}>
                                {group.name}
                            </option>
                        ))}
                    </select>
                    <select
                        className={inputClass}
                        value={filters.status}
                        onChange={(event) =>
                            applyFilters({ ...filters, status: event.target.value })
                        }
                    >
                        <option value="">All statuses</option>
                        {options.statuses.map((status) => (
                            <option key={status.value} value={status.value}>
                                {status.label}
                            </option>
                        ))}
                    </select>
                    <Button type="button" variant="outline" onClick={() => applyFilters(filters)}>
                        Search
                    </Button>
                </div>

                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Company</TableHead>
                            <TableHead>Customer</TableHead>
                            <TableHead>Group</TableHead>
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
                            items.map((profile) => (
                                <TableRow key={profile.id}>
                                    <TableCell className="font-medium">
                                        {profile.customer?.company_name || "—"}
                                    </TableCell>
                                    <TableCell>
                                        <div>
                                            <p>{profile.customer?.name || "—"}</p>
                                            <p className="text-xs text-slate-400">
                                                {profile.customer?.phone ||
                                                    profile.customer?.email ||
                                                    "—"}
                                            </p>
                                        </div>
                                    </TableCell>
                                    <TableCell>{profile.customer_group?.name || "—"}</TableCell>
                                    <TableCell>
                                        <Status value={profile.status} />
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex justify-end gap-1">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                title="Edit B2B customer"
                                                onClick={() => setModal({ open: true, profile })}
                                            >
                                                <Edit size={15} />
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                title="Remove B2B access"
                                                className="text-red-600"
                                                onClick={() => remove(profile)}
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
                                    <Users className="mx-auto mb-2 size-8 text-slate-300" />
                                    <p className="text-sm text-slate-500">
                                        No B2B customers found.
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

            <B2BCustomerFormModal
                open={modal.open}
                profile={modal.profile}
                options={options}
                saving={saving}
                onClose={() => setModal({ open: false, profile: null })}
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
    const tones = {
        active: "bg-emerald-50 text-emerald-700",
        pending: "bg-amber-50 text-amber-700",
        hold: "bg-rose-50 text-rose-700",
    };
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[value] || "bg-slate-100 text-slate-600"}`}
        >
            {value === "hold" ? "On hold" : value?.charAt(0).toUpperCase() + value?.slice(1)}
        </span>
    );
}
