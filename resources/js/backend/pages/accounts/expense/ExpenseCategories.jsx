import { ArrowLeft, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import { Checkbox } from "@backend/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { expenseCategoryService } from "@backend/services/expenseService";
import { toastNotify } from "@backend/utils/toast";

import { useExpenseSourceOptions } from "./expenseSourceOptions";

const EMPTY_CATEGORY = {
    name: "",
    applicable_modules: [],
    is_quick: false,
    is_active: true,
};
const INITIAL_FILTERS = { search: "", status: "", per_page: 20 };
const inputClass = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/20";

function categoryForm(category) {
    if (!category) return { ...EMPTY_CATEGORY };

    return {
        name: category.name,
        applicable_modules: category.applicable_modules || [],
        is_quick: Boolean(category.is_quick),
        is_active: Boolean(category.is_active),
    };
}

export default function ExpenseCategories() {
    const can = useCan();
    const canCreate = can("expense-categories-create");
    const canEdit = can("expense-categories-edit");
    const canDelete = can("expense-categories-delete");
    const navigate = useNavigate();
    const { moduleOptions } = useExpenseSourceOptions();
    const [rows, setRows] = useState([]);
    const selection = useBulkSelection(rows);
    const selectedRows = useMemo(() => rows.filter((row) => selection.selectedIds.includes(row.id)), [rows, selection.selectedIds]);
    const canBulk = canEdit || canDelete;
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY_CATEGORY);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async (nextFilters = INITIAL_FILTERS, nextPage = 1) => {
        setLoading(true);
        try {
            const response = await expenseCategoryService.list({
                ...nextFilters,
                search: nextFilters.search || undefined,
                status: nextFilters.status || undefined,
                page: nextPage,
            });
            setRows(response.data || []);
            setMeta(response.meta || {});
            if (nextPage > (response.meta?.last_page || 1)) setPage(response.meta?.last_page || 1);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load categories.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load(appliedFilters, page);
    }, [appliedFilters, load, page]);

    const search = (nextFilters = filters) => {
        selection.clearSelection();
        setAppliedFilters({ ...nextFilters });
        setPage(1);
    };

    const reset = () => {
        selection.clearSelection();
        setFilters(INITIAL_FILTERS);
        setAppliedFilters({ ...INITIAL_FILTERS });
        setPage(1);
    };

    const showForm = (category = null) => {
        if ((category && !canEdit) || (!category && !canCreate)) return;
        setEditing(category);
        setForm(categoryForm(category));
        setOpen(true);
    };

    const toggleModule = (value) => {
        setForm((current) => ({
            ...current,
            applicable_modules: current.applicable_modules.includes(value)
                ? current.applicable_modules.filter((module) => module !== value)
                : [...current.applicable_modules, value],
        }));
    };

    const save = async (event) => {
        event.preventDefault();
        if ((editing && !canEdit) || (!editing && !canCreate)) return;
        setSaving(true);

        try {
            if (editing) await expenseCategoryService.update(editing.id, form);
            else await expenseCategoryService.create(form);

            toastNotify.success(`Category ${editing ? "updated" : "created"} successfully.`);
            setOpen(false);
            await load(appliedFilters, page);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to save category.");
        } finally {
            setSaving(false);
        }
    };

    const remove = async (category) => {
        if (!canDelete) return;
        if (!window.confirm(`Delete ${category.name}? Existing expense items will keep their names and amounts with no category.`)) return;

        try {
            await expenseCategoryService.remove(category.id);
            toastNotify.success("Category deleted successfully.");
            await load(appliedFilters, page);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete category.");
        }
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await expenseCategoryService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.message);
            await load(appliedFilters, page);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update selected categories.");
            throw error;
        }
    };

    const bulkActions = [
        {
            key: "status", label: "Change Status", icon: RefreshCw, visible: canEdit,
            fields: [{ name: "status", label: "Status", type: "select", required: true, options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }],
            confirm: (count) => `Change status for ${count} selected expense categories?`,
            confirmLabel: "Update status", handler: runBulkAction,
        },
        {
            key: "delete", label: "Delete", icon: Trash2, variant: "danger", visible: canDelete,
            confirm: (count) => `Delete ${count} expense categories? Existing expense items will keep their names and amounts with no category.`,
            confirmLabel: "Delete categories", handler: runBulkAction,
        },
    ];

    return (
        <div className="mx-auto">
            <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row">
                <div className="flex gap-3">
                    <button type="button" title="Back to expenses" onClick={() => navigate(ROUTES.expense.list)} className="h-10 rounded-lg border bg-white p-2">
                        <ArrowLeft size={18} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Expense Categories</h1>
                        <p className="text-sm text-slate-500">Global expense classifications with optional module availability.</p>
                    </div>
                </div>
                {canCreate ? <Button type="button" size="lg" title="Create expense category" onClick={() => showForm()} className="h-10 rounded-lg px-4 font-semibold">
                    <Plus size={16} /> New Category
                </Button> : null}
            </header>

            <div className="relative z-20">
            <DataTableFilters
                variant="dropdown"
                title="Expense Category List"
                fields={[
                    { name: "search", type: "search", placeholder: "Search expense categories...", showInToolbar: true },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        placeholder: "All Statuses",
                        options: [
                            { value: "active", label: "Active" },
                            { value: "inactive", label: "Inactive" },
                        ],
                    },
                ]}
                filters={filters}
                setFilters={setFilters}
                onSearch={search}
                onReset={reset}
                debounceMs={400}
                manual={false}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="category" entityNamePlural="categories" floating />
            </div>

            <DataTable
                className="mt-4 rounded-t-lg"
                columns={[
                    ...(canBulk ? [{ key: "selection", label: <Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all expense categories on this page" />, width: "48px" }] : []),
                    { label: "Category", width: "220px" },
                    { label: "Applicable Modules", width: "280px" },
                    { label: "Quick Item", width: "120px" },
                    { label: "Usage", width: "110px" },
                    { label: "Status", width: "110px" },
                    { label: "Actions", width: "120px", className: "text-center" },
                ]}
                data={rows}
                loading={loading}
                notFoundMessage="No expense categories found."
                renderRow={(category) => (
                    <DataTableRow key={category.id}>
                        {canBulk ? <DataTableCell><Checkbox checked={selection.isSelected(category.id)} onCheckedChange={(checked) => selection.toggleOne(category.id, checked === true)} aria-label={`Select category ${category.name}`} /></DataTableCell> : null}
                        <DataTableCell className="font-semibold text-slate-900">{category.name}</DataTableCell>
                        <DataTableCell className="text-slate-600">{category.applicable_modules?.length ? category.applicable_modules.join(", ") : "All modules"}</DataTableCell>
                        <DataTableCell>{category.is_quick ? "Yes" : "No"}</DataTableCell>
                        <DataTableCell>{category.items_count || 0} items</DataTableCell>
                        <DataTableCell>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${category.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                                {category.is_active ? "Active" : "Inactive"}
                            </span>
                        </DataTableCell>
                        <DataTableCell className="text-center">
                            <div className="flex justify-center gap-2">
                                {canEdit ? <TableEditButton title="Edit category" onClick={() => showForm(category)} /> : null}
                                {canDelete ? <TableDeleteButton title="Delete category" onClick={() => remove(category)} /> : null}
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
                    const nextFilters = { ...filters, per_page: Number(value) };
                    setFilters(nextFilters);
                    setAppliedFilters(nextFilters);
                    setPage(1);
                }}
                className="rounded-b-lg border border-t-0 bg-white"
            />

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="w-[min(700px,calc(100vw-2rem))]">
                    <DialogHeader><DialogTitle>{editing ? "Edit" : "Create"} Expense Category</DialogTitle></DialogHeader>
                    <form className="space-y-4" onSubmit={save}>
                        <label className="block text-sm font-medium">
                            Category Name *
                            <input required value={form.name} placeholder="Enter Category Name" className={`${inputClass} mt-1`} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                        </label>

                        <div className="">
                            <p className="text-sm font-medium">Applicable Modules</p>
                            <p className="mb-2 text-xs text-slate-400">Leave all unchecked to make this category available to every module.</p>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3  border border-slate-100 p-3 rounded-lg bg-slate-50">
                                {moduleOptions.map((module) => (
                                    <label key={module.value} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                                        <input type="checkbox" checked={form.applicable_modules.includes(module.value)} onChange={() => toggleModule(module.value)} /> {module.label}
                                    </label>
                                ))}
                            </div>
                        </div>
                        {editing ? (
                            <>
                            <label className="flex flex-col">
                                <div className="flex gap-2 items-end">
                                <input type="checkbox" checked={form.is_quick} onChange={(event) => setForm({ ...form, is_quick: event.target.checked })} />
                                <span className="text-sm  flex flex-col">Show as Quick Item </span></div>
                                <span className="text-xs text-slate-400 ml-5 ">This shows up in the quick expense entry form</span>
                            </label>
                            <label className="flex items-center gap-2 ">
                                <input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} />
                                <span className="text-sm">Status Active</span>
                            </label>
                            </>
                        ) : null}
                        <div className="flex justify-end gap-2 border-t pt-4">
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Category"}</Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
