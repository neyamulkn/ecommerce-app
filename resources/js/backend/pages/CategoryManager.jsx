import { Save, Tags } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";

import ModuleSelect, { useModuleOptions } from "@backend/components/input/ModuleSelect";
import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { AddButton, CancelButton, TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@backend/components/ui/table";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { moduleCategoryService } from "@backend/services/moduleCategoryService";
import { toastNotify } from "@backend/utils/toast";

const emptyForm = {
    parent_id: "",
    module_key: "",
    name: "",
    slug: "",
    image: "",
    sort_order: 0,
    status: true,
};

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const labelClass = "space-y-1 text-sm font-medium text-cMainBlack dark:text-white";
const formatLabel = (value, labels = {}) => labels[value] || String(value || "").replace(/_/g, " ");
const normalizeModuleSlug = (moduleKey) => String(moduleKey || "").trim().replace(/_/g, "-");
const defaultFilters = { search: "", module_key: "", status: "" };

export default function CategoryManager() {
    const confirmModal = useConfirmAlertModalHook();
    const can = useCan();
    const location = useLocation();
    const scopedModule = useMemo(() => {
        return new URLSearchParams(location.search).get("module") || "";
    }, [location.search]);
    const scopedEmptyForm = useMemo(
        () => ({ ...emptyForm, module_key: scopedModule || emptyForm.module_key }),
        [scopedModule],
    );

    const [categories, setCategories] = useState([]);
    const [options, setOptions] = useState({ categories: [] });
    const { options: moduleOptions } = useModuleOptions();
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0, per_page: 15 });
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState({ ...defaultFilters });
    const [activeParent, setActiveParent] = useState(null);
    const [parentTrail, setParentTrail] = useState([]);
    const [form, setForm] = useState(scopedEmptyForm);
    const [parentSearch, setParentSearch] = useState("");
    const [parentPickerOpen, setParentPickerOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formModalOpen, setFormModalOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [parentLoading, setParentLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const moduleLabels = useMemo(
        () => Object.fromEntries((moduleOptions || []).map((module) => [module.value, module.label])),
        [moduleOptions],
    );
    const moduleChoices = useMemo(() => {
        const choices = moduleOptions || [];
        const currentModule = scopedModule || form.module_key || "";

        if (currentModule && !choices.some((module) => module.value === currentModule)) {
            return [{ value: currentModule, label: formatLabel(currentModule) }, ...choices];
        }

        return choices;
    }, [form.module_key, moduleOptions, scopedModule]);
    const scopedModuleLabel = scopedModule ? formatLabel(scopedModule, moduleLabels) : "";

    const categoryOptions = useMemo(
        () => (options.categories || []).filter((category) => category.id !== editingId),
        [editingId, options.categories],
    );
    const parentOptions = useMemo(() => {
        const searchTerm = parentSearch.trim().toLowerCase();
        const sameModule = categoryOptions.filter((category) => category.module_key === form.module_key);

        if (!searchTerm) {
            return sameModule;
        }

        const matches = sameModule.filter((category) => {
            const label = `${category.parent?.name || ""} ${category.name || ""} ${category.slug || ""}`.toLowerCase();

            return label.includes(searchTerm);
        });
        const selected = sameModule.find((category) => String(category.id) === String(form.parent_id));

        return selected && !matches.some((category) => category.id === selected.id)
            ? [selected, ...matches]
            : matches;
    }, [categoryOptions, form.module_key, form.parent_id, parentSearch]);
    const selectedParent = useMemo(
        () => categoryOptions.find((category) => String(category.id) === String(form.parent_id)),
        [categoryOptions, form.parent_id],
    );
    const formatParentName = (category) => (
        category?.parent?.name ? `${category.parent.name} / ${category.name}` : category?.name
    );
    const availableModules = () => (
        moduleChoices.map((module) => module.value)
    );
    const canCategoryAction = (action, category = null, moduleOverride = null) => {
        if (can(`categories-${action}`)) return true;

        const moduleKey = moduleOverride ?? (scopedModule || category?.module_key || form.module_key);
        const moduleSlug = normalizeModuleSlug(moduleKey);

        return Boolean(moduleSlug) && can(`${moduleSlug}-categories-${action}`);
    };
    const canCreateCategory = () => (
        availableModules().length > 0
        && (
            can("categories-add")
            || (scopedModule
                ? can(`${normalizeModuleSlug(scopedModule)}-categories-add`)
                : availableModules().some((module) => can(`${normalizeModuleSlug(module)}-categories-add`)))
        )
    );

    const fetchCategories = async (nextFilters = filters) => {
        setLoading(true);
        try {
            const response = await moduleCategoryService.list({
                page,
                search: nextFilters.search || undefined,
                module: scopedModule || undefined,
                module_key: !scopedModule ? nextFilters.module_key || undefined : undefined,
                parent_id: activeParent?.id || undefined,
                status: nextFilters.status === "" ? undefined : nextFilters.status === "active",
            });
            setCategories(response.data?.data || []);
            setMeta(response.data?.meta || { current_page: 1, last_page: 1, total: 0, per_page: 15 });
        } catch {
            toastNotify.error("Failed to load categories");
        } finally {
            setLoading(false);
        }
    };

    const fetchOptions = async (params = {}) => {
        setParentLoading(true);
        try {
            const response = await moduleCategoryService.options({
                limit: 25,
                module: scopedModule || form.module_key || undefined,
                ...params,
            });
            const data = response.data?.data || {};
            setOptions((current) => ({
                ...current,
                categories: data.categories || [],
            }));
        } catch {
            setOptions((current) => ({ ...current, categories: [] }));
        } finally {
            setParentLoading(false);
        }
    };

    useEffect(() => {
        fetchOptions();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scopedModule]);

    useEffect(() => {
        if (scopedModule || moduleChoices.length === 0) return;

        setForm((current) => (
            moduleChoices.some((module) => module.value === current.module_key)
                ? current
                : { ...current, module_key: moduleChoices[0].value }
        ));
    }, [scopedModule, moduleChoices]);

    useEffect(() => {
        if (!formModalOpen) return;

        const timer = window.setTimeout(() => {
            fetchOptions({
                module: form.module_key || scopedModule || undefined,
                search: parentSearch || undefined,
                exclude_id: editingId || undefined,
                include_id: form.parent_id || undefined,
                parent_id: activeParent?.id || undefined,
            });
        }, 300);

        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeParent, editingId, form.module_key, form.parent_id, formModalOpen, parentSearch]);

    useEffect(() => {
        fetchCategories();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeParent, page, scopedModule]);

    const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));

    const resetForm = () => {
        setForm(scopedEmptyForm);
        setParentSearch("");
        setParentPickerOpen(false);
        setEditingId(null);
    };

    const closeFormModal = () => {
        setFormModalOpen(false);
        resetForm();
    };

    const openCreateModal = () => {
        if (!canCreateCategory()) return;

        resetForm();
        if (activeParent?.id) {
            setForm((current) => ({
                ...current,
                parent_id: String(activeParent.id),
                module_key: activeParent.module_key || scopedModule || current.module_key,
            }));
        }
        setFormModalOpen(true);
    };

    const payload = () => ({
        ...form,
        parent_id: form.parent_id ? Number(form.parent_id) : null,
        module_key: scopedModule || form.module_key,
        slug: "",
        sort_order: Number(form.sort_order || 0),
    });

    const submit = async (event) => {
        event.preventDefault();
        const nextPayload = payload();
        const action = editingId ? "edit" : "add";

        if (!canCategoryAction(action, null, nextPayload.module_key)) {
            toastNotify.error("You do not have permission for this action");
            return;
        }

        setSaving(true);

        try {
            if (editingId) {
                await moduleCategoryService.update(editingId, nextPayload);
                toastNotify.success("Category updated");
            } else {
                await moduleCategoryService.create(nextPayload);
                toastNotify.success("Category created");
            }
            closeFormModal();
            fetchOptions();
            fetchCategories();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Category save failed");
        } finally {
            setSaving(false);
        }
    };

    const editCategory = (category) => {
        if (!canCategoryAction("edit", category)) return;

        setEditingId(category.id);
        setParentSearch("");
        setParentPickerOpen(false);
        setForm({
            parent_id: category.parent_id ? String(category.parent_id) : "",
            module_key: category.module_key || scopedModule || "",
            name: category.name || "",
            slug: category.slug || "",
            image: category.image || "",
            sort_order: category.sort_order ?? 0,
            status: category.status !== false,
        });
        setFormModalOpen(true);
    };

    const deleteCategory = async (category) => {
        if (!canCategoryAction("delete", category)) return;

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Category",
            message: `Delete "${category.name}"? Child categories will move to this category's parent.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await moduleCategoryService.destroy(category.id);
            toastNotify.success("Category deleted");
            fetchOptions();
            fetchCategories();
        } catch {
            toastNotify.error("Delete failed");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const submitSearch = (nextFilters = filters) => {
        if (page === 1) {
            fetchCategories(nextFilters);
            return;
        }

        setPage(1);
    };

    const resetFilters = () => {
        const nextFilters = { ...defaultFilters };
        setFilters(nextFilters);
        submitSearch(nextFilters);
    };

    const openChildren = (category) => {
        if (!Number(category.children_count || 0)) return;

        setActiveParent(category);
        setParentTrail((current) => [...current, category]);
        setPage(1);
    };

    const clearActiveParent = () => {
        setActiveParent(null);
        setParentTrail([]);
        setPage(1);
    };

    const openParentTrailStep = (index) => {
        setParentTrail((current) => {
            const nextTrail = current.slice(0, index + 1);
            setActiveParent(nextTrail[nextTrail.length - 1] || null);

            return nextTrail;
        });
        setPage(1);
    };

    const canSaveCategory = canCategoryAction(editingId ? "edit" : "add", null, scopedModule || form.module_key);
    const tableColumnCount = scopedModule ? 5 : 6;

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-semibold text-cMainBlack dark:text-white">
                        <Tags size={22} />
                        {scopedModuleLabel ? `${scopedModuleLabel} Categories` : "Module Categories"}
                    </h1>
                    <p className="text-sm text-cTextLightGray">
                        {scopedModuleLabel
                            ? `${scopedModuleLabel} category hierarchy for listings, filters, and related items.`
                            : "Shared category manager for products and other modules."}
                    </p>
                </div>
                {canCreateCategory() ? (
                    <AddButton type="button" onClick={openCreateModal}>
                        Add Category
                    </AddButton>
                ) : null}
            </div>

            {activeParent ? (
                <div className="rounded-br12 border common-border-color bg-white p-3 text-sm shadow-sales-report dark:bg-cDarkCard">
                    <div className="flex flex-wrap items-center gap-1 text-cTextLightGray">
                        <span>Showing children under</span>
                        <button type="button" className="font-medium text-cPrimary600 hover:underline" onClick={clearActiveParent}>
                            All categories
                        </button>
                        {parentTrail.map((category, index) => {
                            const isLast = index === parentTrail.length - 1;

                            return (
                                <span key={`${category.id}-${index}`} className="flex items-center gap-1">
                                    <span>/</span>
                                    {isLast ? (
                                        <span className="font-medium text-cMainBlack dark:text-white">{category.name}</span>
                                    ) : (
                                        <button type="button" className="font-medium text-cPrimary600 hover:underline" onClick={() => openParentTrailStep(index)}>
                                            {category.name}
                                        </button>
                                    )}
                                </span>
                            );
                        })}
                    </div>
                </div>
            ) : null}

            <DataTableFilters
                variant="dropdown"
                title={`${scopedModuleLabel || "Module"} Category List`}
                fields={[
                    { name: "search", type: "search", placeholder: "Search name or slug...", showInToolbar: true },
                    ...(!scopedModule ? [{ name: "module_key", type: "select", label: "Module", placeholder: "All modules", options: moduleChoices }] : []),
                    { name: "status", type: "select", label: "Status", placeholder: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={submitSearch}
                onReset={resetFilters}
                debounceMs={400}
            />
            <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkCard">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-16">SL</TableHead>
                            <TableHead>Category</TableHead>
                            {!scopedModule ? <TableHead>Module</TableHead> : null}
                            <TableHead>Children</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={tableColumnCount} className="py-10 text-center text-cTextLightGray">Loading categories...</TableCell>
                            </TableRow>
                        ) : categories.length ? categories.map((category, index) => (
                            <TableRow key={category.id}>
                                <TableCell className="text-cTextLightGray">
                                    {((meta.current_page || page || 1) - 1) * (meta.per_page || 15) + index + 1}
                                </TableCell>
                                <TableCell>
                                    <div className="font-medium text-cMainBlack dark:text-white">{category.name}</div>
                                    <div className="text-xs text-cTextLightGray">
                                        {category.parent?.name ? `${category.parent.name} / ` : ""}{category.slug}
                                    </div>
                                </TableCell>
                                {!scopedModule ? (
                                    <TableCell>
                                        <span className="rounded-full bg-cGray100 px-2 py-0.5 text-xs text-cGray700 dark:bg-cDarkView dark:text-cGray300">
                                            {formatLabel(category.module_key, moduleLabels)}
                                        </span>
                                    </TableCell>
                                ) : null}
                                <TableCell>
                                    <button
                                        type="button"
                                        disabled={!Number(category.children_count || 0)}
                                        className={`text-sm ${Number(category.children_count || 0) ? "font-medium text-cPrimary600 hover:underline" : "cursor-default text-cTextLightGray"}`}
                                        onClick={() => openChildren(category)}
                                    >
                                        {Number(category.children_count || 0)}
                                    </button>
                                </TableCell>
                                <TableCell>
                                    <span className={`rounded-full px-2 py-0.5 text-xs ${category.status ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                                        {category.status ? "active" : "inactive"}
                                    </span>
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex justify-end gap-2">
                                        {canCategoryAction("edit", category) ? (
                                            <TableEditButton onClick={() => editCategory(category)} />
                                        ) : null}
                                        {canCategoryAction("delete", category) ? (
                                            <TableDeleteButton onClick={() => deleteCategory(category)} />
                                        ) : null}
                                    </div>
                                </TableCell>
                            </TableRow>
                        )) : (
                            <TableRow>
                                <TableCell colSpan={tableColumnCount} className="py-10 text-center text-cTextLightGray">No categories found.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
                <DataTablePagination
                    type="paginate"
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={meta.per_page || 15}
                />
            </div>

            <Dialog open={formModalOpen} onOpenChange={(open) => { if (!open) closeFormModal(); }}>
                <DialogContent className="max-h-[90vh] w-[min(760px,calc(100vw-2rem))] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editingId ? "Edit Category" : "Add Category"}</DialogTitle>
                    </DialogHeader>

                    <form id="category-form" onSubmit={submit} className="space-y-4">
                        <div className="grid gap-3">
                            {!scopedModule ? (
                                <label className={labelClass}>
                                    <span>Module *</span>
                                    <ModuleSelect
                                        className={inputClass}
                                        includeInstalled={false}
                                        options={moduleChoices}
                                        required
                                        value={form.module_key}
                                        onChange={(value) => {
                                            set("module_key", value);
                                            set("parent_id", "");
                                            setParentSearch("");
                                        }}
                                    />
                                </label>
                            ) : null}

                            <label className={labelClass}>
                                <span>Name *</span>
                                <input className={inputClass} value={form.name} onChange={(event) => set("name", event.target.value)} placeholder="Enter category name" required />
                            </label>

                            <div
                                className={labelClass}
                                onBlur={(event) => {
                                    if (!event.currentTarget.contains(event.relatedTarget)) {
                                        setParentPickerOpen(false);
                                    }
                                }}
                            >
                                <span>Parent</span>
                                <div className="relative">
                                    <input
                                        className={inputClass}
                                        value={parentSearch}
                                        onChange={(event) => {
                                            setParentSearch(event.target.value);
                                            setParentPickerOpen(true);
                                        }}
                                        onFocus={() => setParentPickerOpen(true)}
                                        placeholder={selectedParent ? formatParentName(selectedParent) : "Search parent category..."}
                                    />
                                    {parentPickerOpen ? (
                                        <div className="absolute left-0 right-0 z-20 mt-1 max-h-60 overflow-y-auto rounded-br8 border border-cGray200 bg-white py-1 shadow-sales-report dark:border-cDarkCharcoal dark:bg-cDarkCard">
                                            <button
                                                type="button"
                                                className="block w-full px-3 py-2 text-left text-sm text-cMainBlack hover:bg-cGray50 dark:text-white dark:hover:bg-cDarkView"
                                                onClick={() => {
                                                    set("parent_id", "");
                                                    setParentSearch("");
                                                    setParentPickerOpen(false);
                                                }}
                                            >
                                                No parent
                                            </button>
                                            {parentLoading ? (
                                                <div className="px-3 py-2 text-sm text-cTextLightGray">Loading parent categories...</div>
                                            ) : null}
                                            {parentOptions.map((category) => (
                                                <button
                                                    key={category.id}
                                                    type="button"
                                                    className={`block w-full px-3 py-2 text-left text-sm hover:bg-cGray50 dark:hover:bg-cDarkView ${String(form.parent_id) === String(category.id) ? "bg-cGray100 text-cPrimary600 dark:bg-cDarkView" : "text-cMainBlack dark:text-white"}`}
                                                    onClick={() => {
                                                        set("parent_id", String(category.id));
                                                        setParentSearch("");
                                                        setParentPickerOpen(false);
                                                    }}
                                                >
                                                    {formatParentName(category)}
                                                </button>
                                            ))}
                                            {parentSearch && !parentLoading && parentOptions.length === 0 ? (
                                                <div className="px-3 py-2 text-sm text-cTextLightGray">No matching parent categories</div>
                                            ) : null}
                                        </div>
                                    ) : null}
                                </div>
                                <div className="text-xs font-normal text-cTextLightGray">
                                    {selectedParent ? `Selected: ${formatParentName(selectedParent)}` : "No parent selected"}
                                </div>
                            </div>

                            <ImagePickerControl label="Image" value={form.image} uploadText="Upload Image" onChange={(value) => set("image", value)} />
                        </div>

                        <label className={labelClass}>
                            <span>Status</span>
                            <select className={inputClass} value={form.status ? "active" : "inactive"} onChange={(event) => set("status", event.target.value === "active")}>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                        </label>

                    </form>

                    <DialogFooter>
                        <CancelButton type="button" onClick={closeFormModal}>
                            Cancel
                        </CancelButton>
                        <Button type="submit" form="category-form" disabled={saving || !canSaveCategory} className="gap-2 bg-green-600 text-white hover:bg-green-700">
                            <Save size={15} /> {saving ? "Saving..." : editingId ? "Update Category" : "Create Category"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
