import { FolderTree, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { blogService, unwrap } from "@backend/services/blogService";
import { toastNotify } from "@backend/utils/toast";

import { BlogHeader, EmptyState, inputClass } from "./BlogUi";

const emptyForm = {
    name: "",
    description: "",
};

const defaultFilters = {
    search: "",
    per_page: 20,
};

export default function BlogCategories() {
    const can = useCan();
    const canManage = can("blog-categories-manage");
    const confirm = useConfirmAlertModalHook();
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters);
    const [appliedFilters, setAppliedFilters] = useState(defaultFilters);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);

    const loadCategories = useCallback(async () => {
        setLoading(true);

        try {
            const result = unwrap(await blogService.categories({ ...appliedFilters, page }));
            setItems(result.items || []);
            setMeta(result.meta || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load categories.");
        } finally {
            setLoading(false);
        }
    }, [appliedFilters, page]);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    const openCategoryForm = (category = null) => {
        setEditingCategory(category);
        setForm(category
            ? { name: category.name || "", description: category.description || "" }
            : emptyForm);
        setModalOpen(true);
    };

    const saveCategory = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            if (editingCategory) {
                await blogService.updateCategory(editingCategory.id, form);
            } else {
                await blogService.createCategory(form);
            }

            toastNotify.success("Category saved.");
            setModalOpen(false);
            await loadCategories();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to save category.");
        } finally {
            setSaving(false);
        }
    };

    const deleteCategory = async (category) => {
        const confirmed = await confirm.configAlertModal({
            title: "Delete category?",
            message: `Delete “${category.name}”? Categories currently used by posts are protected.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        try {
            await blogService.deleteCategory(category.id);
            toastNotify.success("Category deleted.");
            await loadCategories();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete category.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const applyFilters = (nextFilters = filters) => {
        setAppliedFilters(nextFilters);
        setPage(1);
    };

    const resetFilters = () => {
        setFilters(defaultFilters);
        setAppliedFilters(defaultFilters);
        setPage(1);
    };

    const changePerPage = (value) => {
        const nextFilters = { ...filters, per_page: Number(value) };
        setFilters(nextFilters);
        setAppliedFilters(nextFilters);
        setPage(1);
    };

    return (
        <div className="space-y-5">
            <BlogHeader
                title="Blog categories"
                subtitle="Organize blog posts into clear topics for discovery and navigation."
                action={canManage ? "New category" : null}
                onAction={() => openCategoryForm()}
            />

            <DataTableFilters
                variant="dropdown"
                title="Category List"
                fields={[{
                    name: "search",
                    type: "search",
                    placeholder: "Search categories…",
                    showInToolbar: true,
                }]}
                filters={filters}
                setFilters={setFilters}
                onSearch={applyFilters}
                onReset={resetFilters}
                manual={false}
            />

            <DataTable
                className="rounded-t-2xl"
                columns={[
                    { label: "Category", width: "300px" },
                    { label: "Description", width: "420px" },
                    { label: "Posts", width: "100px" },
                    { label: "Actions", width: "110px", className: "text-center" },
                ]}
                data={items}
                loading={loading}
                notFoundMessage={(
                    <EmptyState
                        title="No categories yet"
                        message="Create the first one to organize your stories."
                    />
                )}
                renderRow={(category) => (
                    <DataTableRow key={category.id}>
                        <DataTableCell>
                            <div className="flex items-center gap-3">
                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                    <FolderTree size={17} />
                                </span>
                                <div>
                                    <p className="font-semibold text-slate-900">{category.name}</p>
                                    <p className="text-xs text-slate-400">/{category.slug}</p>
                                </div>
                            </div>
                        </DataTableCell>
                        <DataTableCell className="text-sm text-slate-500">
                            {category.description || "—"}
                        </DataTableCell>
                        <DataTableCell>{category.posts_count || 0}</DataTableCell>
                        <DataTableCell>
                            <div className="flex justify-center gap-1">
                                {canManage ? <button
                                    type="button"
                                    title="Edit category"
                                    onClick={() => openCategoryForm(category)}
                                    className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"
                                >
                                    <Pencil size={16} />
                                </button> : null}
                                {canManage ? <button
                                    type="button"
                                    title="Delete category"
                                    onClick={() => deleteCategory(category)}
                                    className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                                >
                                    <Trash2 size={16} />
                                </button> : null}
                                {!canManage ? <span className="text-slate-400">—</span> : null}
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
            />

            <DataTablePagination
                meta={meta}
                page={page}
                setPage={setPage}
                loading={loading}
                perPage={filters.per_page}
                onPerPageChange={changePerPage}
                className="-mt-5 rounded-b-2xl border border-t-0 bg-white"
            />

            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="w-[min(620px,calc(100vw-2rem))]">
                    <DialogHeader>
                        <DialogTitle>{editingCategory ? "Edit" : "Create"} category</DialogTitle>
                    </DialogHeader>

                    <form onSubmit={saveCategory} className="space-y-4">
                        <label className="block text-sm font-medium">
                            Name *
                            <input
                                required
                                value={form.name}
                                onChange={(event) => setForm({ ...form, name: event.target.value })}
                                className={`${inputClass} mt-1`}
                            />
                        </label>
                        <label className="block text-sm font-medium">
                            Description
                            <textarea
                                rows={3}
                                value={form.description}
                                onChange={(event) => setForm({ ...form, description: event.target.value })}
                                className={`${inputClass} mt-1`}
                            />
                        </label>
                        <div className="flex justify-end gap-2 border-t pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setModalOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={saving}
                                className="gap-2"
                            >
                                <Plus size={15} />
                                {saving ? "Saving…" : "Save"}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
