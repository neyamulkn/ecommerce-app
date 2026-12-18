import { Ban, Building2, CheckCircle2, Edit, Plus, Tags, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableViewButton } from "@backend/components/ui/buttons";
import { Checkbox } from "@backend/components/ui/checkbox";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { supplierService } from "@backend/services/supplierService";
import { toastNotify } from "@backend/utils/toast";

import SupplierFormModal from "./SupplierFormModal";
import { supplierTypeSelectOptions, useSupplierTypes } from "./supplierTypeOptions";
import SupplierTypesModal from "./SupplierTypesModal";

const INITIAL_FILTERS = { search: "", type: "", status: "", per_page: 20 };

function titleCase(value) {
    return String(value || "-").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function Suppliers() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const activeRequest = useRef(null);
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState([]);
    const selection = useBulkSelection(rows);
    const selectedRows = useMemo(
        () => rows.filter((row) => selection.selectedIds.includes(row.id)),
        [rows, selection.selectedIds]
    );
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const [typesOpen, setTypesOpen] = useState(false);
    const { types, reload: reloadTypes } = useSupplierTypes();
    const typeOptions = supplierTypeSelectOptions(types);
    const typeNames = Object.fromEntries(typeOptions.map((type) => [type.value, type.label]));
    const canBulkManage = can("supplier.update") || can("supplier.delete");

    const load = useCallback(async (nextFilters = appliedFilters, nextPage = page) => {
        activeRequest.current?.abort();
        const controller = new AbortController();
        activeRequest.current = controller;
        setLoading(true);
        try {
            const response = await supplierService.list({
                ...nextFilters,
                search: nextFilters.search || undefined,
                type: nextFilters.type || undefined,
                status: nextFilters.status || undefined,
                page: nextPage,
            }, { signal: controller.signal });
            setRows(response.data || []);
            setMeta(response.meta || {});
        } catch (error) {
            if (error.code === "ERR_CANCELED") return;
            toastNotify.error(error.response?.data?.message || "Unable to load suppliers.");
        } finally {
            if (activeRequest.current === controller) setLoading(false);
        }
    }, [appliedFilters, page]);

    useEffect(() => {
        load(appliedFilters, page);
    }, [appliedFilters, load, page]);

    useEffect(() => () => {
        activeRequest.current?.abort();
        activeRequest.current = null;
    }, []);

    const showForm = (supplier = null) => {
        setEditing(supplier);
        setErrors({});
        setModalOpen(true);
    };

    const save = async (payload) => {
        setSaving(true);
        setErrors({});
        try {
            if (editing) await supplierService.update(editing.id, payload);
            else await supplierService.create(payload);
            toastNotify.success(`Supplier ${editing ? "updated" : "created"} successfully.`);
            setModalOpen(false);
            await load();
        } catch (error) {
            setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, messages]) => [
                key,
                Array.isArray(messages) ? messages[0] : messages,
            ])));
            toastNotify.error(error.response?.data?.message || "Unable to save supplier.");
        } finally {
            setSaving(false);
        }
    };

    const remove = async (supplier) => {
        const accepted = await confirm.configAlertModal({
            title: "Delete Supplier",
            message: `Delete supplier "${supplier.name}"? Suppliers used by expenses must be made inactive instead.`,
            type: "danger",
            confirmText: "Delete Supplier",
            cancelText: "Keep Supplier",
        });
        if (!accepted) return;

        try {
            await supplierService.remove(supplier.id);
            toastNotify.success("Supplier deleted successfully.");
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete supplier.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const runBulkAction = async (action, selectedIds, values = {}) => {
        try {
            const response = await supplierService.bulkAction(action, selectedIds, values);
            toastNotify.success(response.message);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update selected suppliers.");
            throw error;
        }
    };

    const bulkActions = [
        {
            key: "activate", label: "Activate", icon: CheckCircle2, permission: "supplier.update",
            disabled: ({ selectedRows: selected }) => !selected.some((supplier) => supplier.status !== "active"),
            confirm: (_, { selectedRows: selected }) => `Activate ${selected.filter((supplier) => supplier.status !== "active").length} inactive supplier(s)? Already active selections will be skipped.`,
            handler: ({ selectedIds }) => runBulkAction("change_status", selectedIds, { status: "active" }),
        },
        {
            key: "deactivate", label: "Deactivate", icon: Ban, permission: "supplier.update",
            disabled: ({ selectedRows: selected }) => !selected.some((supplier) => supplier.status !== "inactive"),
            confirm: (_, { selectedRows: selected }) => `Deactivate ${selected.filter((supplier) => supplier.status !== "inactive").length} active supplier(s)? Existing records will remain available in history.`,
            handler: ({ selectedIds }) => runBulkAction("change_status", selectedIds, { status: "inactive" }),
        },
        {
            key: "delete", label: "Delete unused", icon: Trash2, variant: "danger", permission: "supplier.delete",
            disabled: ({ selectedRows: selected }) => !selected.some((supplier) => Number(supplier.expenses_count || 0) === 0),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter((supplier) => Number(supplier.expenses_count || 0) === 0).length;
                const skipped = selected.length - eligible;
                return `Permanently delete ${eligible} unused supplier${eligible === 1 ? "" : "s"}?${skipped ? ` ${skipped} supplier${skipped === 1 ? "" : "s"} with expense history will be skipped.` : ""}`;
            },
            confirmLabel: "Delete suppliers",
            handler: ({ selectedIds }) => runBulkAction("delete", selectedIds),
        },
    ];

    return (
        <div className="min-h-screen">
            <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Building2 size={23} /> Suppliers</h1>
                    <p className="mt-1 text-sm text-slate-500">Maintain supplier identities, payment terms and contact information.</p>
                </div>
                <div className="flex gap-2">
                    {can("supplier.update") ? (
                        <Button type="button" variant="outline" title="Manage supplier types" onClick={() => setTypesOpen(true)} className="h-10 rounded-lg">
                            <Tags size={16} /> Supplier Types
                        </Button>
                    ) : null}
                    {can("supplier.create") ? (
                        <Button type="button" title="Add supplier" onClick={() => showForm()} className="h-10 rounded-lg px-4 font-semibold">
                            <Plus size={16} /> Add Supplier
                        </Button>
                    ) : null}
                </div>
            </header>

            <div className="relative z-20">
            <DataTableFilters
                variant="dropdown"
                title="Supplier List"
                fields={[
                    { name: "search", type: "search", placeholder: "Search supplier, contact, phone or email", showInToolbar: true },
                    { name: "type", type: "select", label: "Supplier Type", placeholder: "All Types", options: typeOptions },
                    {
                        name: "status", type: "select", label: "Status", placeholder: "All Statuses",
                        options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }],
                    },
                ]}
                filters={filters}
                setFilters={setFilters}
                onSearch={(next) => { selection.clearSelection(); setAppliedFilters({ ...next }); setPage(1); }}
                onReset={() => { selection.clearSelection(); setFilters(INITIAL_FILTERS); setAppliedFilters(INITIAL_FILTERS); setPage(1); }}
                debounceMs={400}
                manual={false}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} can={can} entityName="supplier" entityNamePlural="suppliers" floating />
            </div>

            <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report">
            <DataTable
                className="border-0 shadow-none"
                columns={[
                    ...(canBulkManage ? [{ key: "selection", label: <Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all suppliers on this page" />, width: "48px" }] : []),
                    { label: "Supplier", width: "240px" },
                    { label: "Type", width: "160px" },
                    { label: "Contact", width: "230px" },
                    { label: "Currency", width: "100px" },
                    { label: "Terms", width: "120px" },
                    { label: "Expenses", width: "100px" },
                    { label: "Status", width: "100px" },
                    { label: "Actions", width: "120px", className: "text-center" },
                ]}
                data={rows}
                loading={loading}
                notFoundMessage="No suppliers found."
                renderRow={(supplier) => (
                    <DataTableRow key={supplier.id}>
                        {canBulkManage ? <DataTableCell><Checkbox checked={selection.isSelected(supplier.id)} onCheckedChange={(checked) => selection.toggleOne(supplier.id, checked === true)} aria-label={`Select supplier ${supplier.name}`} /></DataTableCell> : null}
                        <DataTableCell>
                            <Link to={ROUTES.supplier.details(supplier.id)}><p className="font-semibold text-slate-900">{supplier.name}</p></Link>
                            <p className="text-xs text-slate-400">{supplier.supplier_no}</p>
                        </DataTableCell>
                        <DataTableCell>{typeNames[supplier.type] || titleCase(supplier.type)}</DataTableCell>
                        <DataTableCell>
                            <p className="font-medium text-slate-700">{supplier.contact_person || "-"}</p>
                            <p className="text-xs text-slate-400">{supplier.phone || supplier.email || "No contact"}</p>
                        </DataTableCell>
                        <DataTableCell className="font-semibold">{supplier.currency}</DataTableCell>
                        <DataTableCell>{supplier.payment_terms_days ? `${supplier.payment_terms_days} days` : "Due now"}</DataTableCell>
                        <DataTableCell>{supplier.expenses_count || 0}</DataTableCell>
                        <DataTableCell>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${supplier.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                                {titleCase(supplier.status)}
                            </span>
                        </DataTableCell>
                        <DataTableCell className="w-10 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                                <Link to={ROUTES.supplier.details(supplier.id)}><TableViewButton>View</TableViewButton></Link>
                                {can("supplier.update") || can("supplier.delete") ? <DropdownMenu modal={false}>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" title="More actions" className="size-9 items-center justify-center rounded-md bg-gray-100 hover:bg-gray-200 hover:text-blue-800">
                                            <DynamicIcon name="MoreVerticalIcon" size={16} />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="min-w-40">
                                        {can("supplier.update") ? <DropdownMenuItem onClick={() => showForm(supplier)}><Edit size={16} /> Edit</DropdownMenuItem> : null}
                                        {can("supplier.delete") ? <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => remove(supplier)}><Trash2 className="text-red-600" size={14} /> Delete</DropdownMenuItem> : null}
                                    </DropdownMenuContent>
                                </DropdownMenu> : null}
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
            />
            <DataTablePagination
                meta={meta}
                page={page}
                setPage={(value) => { selection.clearSelection(); setPage(value); }}
                loading={loading}
                perPage={filters.per_page}
                onPerPageChange={(value) => {
                    selection.clearSelection();
                    const next = { ...filters, per_page: Number(value) };
                    setFilters(next);
                    setAppliedFilters(next);
                    setPage(1);
                }}
            />
            </div>

            <SupplierFormModal open={modalOpen} supplier={editing} saving={saving} errors={errors} onClose={() => setModalOpen(false)} onSubmit={save} />
            <SupplierTypesModal open={typesOpen} onClose={() => setTypesOpen(false)} onChanged={reloadTypes} />
            <ConfirmAlertModal alertModalContent={confirm.alertModalContent} handleAlertConfirm={confirm.handleAlertConfirm} handleAlertClose={confirm.handleAlertClose} />
        </div>
    );
}
