import {
    Plus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { useModuleOptions } from "@backend/components/input/ModuleSelect";
import SkeletonTable from "@backend/components/skeletons/SkeletonTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import { Button } from "@backend/components/ui/button";
import { TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@backend/components/ui/table";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { attributeService } from "@backend/services/attributeService";
import { toastNotify } from "@backend/utils/toast";

const TYPES = [
    { value: "checkbox",     label: "Checkbox" },
    { value: "radio",        label: "Radio" },
    { value: "select",       label: "Select" },
    // { value: "text",         label: "Text" },
    // { value: "textarea",     label: "Textarea" },
    // { value: "number",       label: "Number" },
    // { value: "date",         label: "Date" },
    // { value: "file",         label: "File" },
];

const BOOL_OPTIONS = [
    { value: "true",  label: "Active" },
    { value: "false", label: "Inactive" },
];

const TYPE_COLORS = {
    text:         "bg-slate-100 text-slate-600",
    textarea:     "bg-slate-100 text-slate-600",
    number:       "bg-blue-100 text-blue-700",
    select:       "bg-purple-100 text-purple-700",
    multi_select: "bg-indigo-100 text-indigo-700",
    checkbox:     "bg-green-100 text-green-700",
    radio:        "bg-orange-100 text-orange-700",
    date:         "bg-yellow-100 text-yellow-700",
    file:         "bg-pink-100 text-pink-700",
};

const OPTION_TYPES = ["select", "multi_select", "checkbox", "radio"];
function normalizeModuleSlug(moduleKey) {
    return String(moduleKey || "").trim().replace(/_/g, "-");
}

function formatModuleLabel(moduleKey) {
    return String(moduleKey || "")
        .replace(/[_-]/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

function StatusBadge({ status }) {
    return (
        <span className={
            status
                ? "inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700"
                : "inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500"
        }>
            {status ? "Active" : "Inactive"}
        </span>
    );
}

function TypeBadge({ type }) {
    return (
        <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${TYPE_COLORS[type] || "bg-slate-100 text-slate-600"}`}>
            {type}
        </span>
    );
}

function buildAttributeFields(moduleOptions = [], showModuleField = false, includeOptions = false) {
    const fields = [
        ...(showModuleField ? [{ name: "module_key", label: "Module", type: "module-select", required: true, options: moduleOptions }] : []),
        { name: "name",          label: "Name",       type: "text",   required: true,  placeholder: "e.g. Star Rating, Check-in Time" },
        { name: "type",          label: "Field Type", type: "select", required: true, options: TYPES },
    ];

    return [
        ...fields,
        ...(includeOptions ? [{
            name: "options",
            label: "Preset Options",
            type: "tags-input",
            required: false,
            allowCreate: true,
            mode: "inline",
            outputFormat: "label",
            placeholder: "Type an option and press Enter...",
            helpText: "Add reusable values such as Red, Blue, S, M, or L. You can manage them later too.",
            onDepend: { dependField: "type", value: OPTION_TYPES },
        }] : []),
        { name: "sort_order",      label: "Sort Order",      type: "number", required: false },
        { name: "status",          label: "Status",          type: "radio",  required: true,  options: BOOL_OPTIONS },
    ];
}

function buildInitialData(attribute = null, moduleKey) {
    return {
        name:            attribute?.name            ?? "",
        type:            attribute?.type            ?? "select",
        is_feature:      String(false),
        placeholder:     attribute?.placeholder     ?? "",
        default_value:   attribute?.default_value   ?? "",
        is_required:     String(attribute?.is_required     ?? false),
        is_filterable:   String(attribute?.is_filterable   ?? false),
        is_searchable:   String(attribute?.is_searchable   ?? false),
        show_in_listing: String(attribute?.show_in_listing ?? false),
        show_in_details: String(attribute?.show_in_details ?? true),
        sort_order:      String(attribute?.sort_order      ?? 0),
        status:          String(attribute?.status          ?? true),
        module_key:      attribute?.module_key ?? moduleKey,
    };
}

export default function AttributeManager() {
    const confirmModal   = useConfirmAlertModalHook();
    const [searchParams] = useSearchParams();
    const can = useCan();

    const lockedModule = searchParams.get("module") || null;
    const [activeModule, setActiveModule] = useState(lockedModule ?? "");
    const showModuleSelect = !lockedModule;
    const activeModuleSlug = normalizeModuleSlug(activeModule);
    const canAttributeAction = (action, moduleKey = activeModule) => {
        const slug = normalizeModuleSlug(moduleKey);

        return Boolean(moduleKey) && (can(`attributes-${action}`) || can(`${slug}-attributes-${action}`));
    };
    const canEditAttribute = Boolean(activeModule) && (can("attributes-edit") || can(`${activeModuleSlug}-attributes-edit`));
    const canDeleteAttribute = Boolean(activeModule) && (can("attributes-delete") || can(`${activeModuleSlug}-attributes-delete`));

    const [attributes, setAttributes] = useState([]);
    const { options: moduleOptions } = useModuleOptions();
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const selectModuleOptions = !activeModule || moduleOptions.some((module) => module.value === activeModule)
        ? moduleOptions
        : [{ value: activeModule, label: formatModuleLabel(activeModule) }, ...moduleOptions];
    const activeModuleLabel = selectModuleOptions.find((module) => module.value === activeModule)?.label ?? formatModuleLabel(activeModule);
    const showFormModuleSelect = showModuleSelect && selectModuleOptions.length > 1;
    const canAddAttribute = showModuleSelect
        ? selectModuleOptions.some((module) => canAttributeAction("add", module.value))
        : canAttributeAction("add");

    useEffect(() => {
        if (lockedModule) setActiveModule(lockedModule);
    }, [lockedModule]);

    useEffect(() => {
        if (lockedModule || moduleOptions.length === 0) return;

        setActiveModule((current) => (
            moduleOptions.some((module) => module.value === current) ? current : moduleOptions[0].value
        ));
    }, [lockedModule, moduleOptions]);

    useEffect(() => {
        if (!activeModule) {
            setAttributes([]);
            setLoading(false);
            return;
        }

        loadAttributes(activeModule);
    }, [activeModule, status]);

    async function loadAttributes(moduleKey, nextFilters = { search, status }) {
        setLoading(true);
        try {
            const res = await attributeService.list(moduleKey, buildListParams(nextFilters));
            setAttributes(res.data?.data || []);
        } catch {
            toastNotify.error("Failed to load attributes");
        } finally {
            setLoading(false);
        }
    }

    function buildListParams(nextFilters = { search, status }) {
        return {
            is_feature: 0,
            search: nextFilters.search.trim() || undefined,
            status: nextFilters.status === "" ? undefined : nextFilters.status === "active",
        };
    }

    function submitSearch(nextFilters) {
        const moduleKey = nextFilters.module_key || activeModule;

        if (moduleKey) {
            loadAttributes(moduleKey, nextFilters);
        }
    }

    function updateFilters(updater) {
        const current = { search, status, module_key: activeModule };
        const next = typeof updater === "function" ? updater(current) : updater;
        setSearch(next.search ?? "");
        setStatus(next.status ?? "");
        if (showModuleSelect && next.module_key) setActiveModule(next.module_key);
    }

    function resetFilters() {
        const next = { search: "", status: "", module_key: activeModule };
        setSearch("");
        setStatus("");
        submitSearch(next);
    }

    function normalizePayload(vals, moduleKey) {
        const payload = {
            module_key:       moduleKey,
            group_name:       null,
            name:             vals.name,
            type:             vals.type,
            is_feature:       false,
            placeholder:      vals.placeholder || null,
            default_value:    vals.default_value || null,
            is_required:      vals.is_required === "true",
            is_filterable:    vals.is_filterable === "true",
            is_searchable:    vals.is_searchable === "true",
            show_in_listing:  vals.show_in_listing === "true",
            show_in_details:  vals.show_in_details === "true",
            sort_order:       parseInt(vals.sort_order) || 0,
            status:           vals.status === "true",
        };

        if (Array.isArray(vals.options)) {
            payload.options = vals.options
                .map((option) => String(option || "").trim())
                .filter(Boolean);
        }

        return payload;
    }

    function openCreateModal() {
        if (!canAddAttribute) return;

        openFormModal({
            mode: "create",
            title: "Add Attribute",
            buttonName: "Add Attribute",
            initialData: buildInitialData(null, activeModule),
            fields: buildAttributeFields(selectModuleOptions, showFormModuleSelect, true),
            onSubmit: async ({ inputValues }) => {
                const moduleKey = inputValues.module_key || activeModule;
                const payload = normalizePayload(inputValues, moduleKey);

                await attributeService.create(payload);
                if (moduleKey !== activeModule) {
                    setActiveModule(moduleKey);
                } else {
                    await loadAttributes(moduleKey);
                }

                toastNotify.success("Attribute created");
            },
        });
    }

    function openEditModal(attribute) {
        if (!canEditAttribute) return;

        openFormModal({
            mode: "edit",
            title: `Edit "${attribute.name}"`,
            buttonName: "Save Changes",
            initialData: buildInitialData(attribute, activeModule),
            fields: buildAttributeFields(selectModuleOptions, showFormModuleSelect),
            onSubmit: async ({ inputValues }) => {
                const moduleKey = inputValues.module_key || activeModule;
                const payload = normalizePayload(inputValues, moduleKey);

                await attributeService.update(attribute.id, payload);
                if (moduleKey !== activeModule) {
                    setActiveModule(moduleKey);
                } else {
                    await loadAttributes(moduleKey);
                }

                toastNotify.success("Attribute updated");
            },
        });
    }

    async function deleteAttribute(attribute) {
        if (!canDeleteAttribute) return;

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Attribute",
            message: `Delete "${attribute.name}"? All saved options for this attribute will also be removed.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await attributeService.destroy(attribute.id);
            setAttributes((prev) => prev.filter((item) => item.id !== attribute.id));
            toastNotify.success("Attribute deleted");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete attribute");
        } finally {
            confirmModal.handleAlertClose();
        }
    }

    return (
        <>
            <div className="space-y-4">
                <div className="flex flex-col gap-3 rounded border bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-2xl font-bold">
                            {lockedModule
                                ? `${activeModuleLabel} Attributes`
                                : "Attribute Manager"}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Define dynamic fields, filters, and reusable options per module.
                        </p>
                    </div>
                    {canAddAttribute ? (
                        <Button onClick={openCreateModal} className="gap-2">
                            <Plus size={16} /> Add New Attribute
                        </Button>
                    ) : null}
                </div>

                <DataTableFilters
                    variant="dropdown"
                    title={`${activeModuleLabel || "Module"} Attribute List`}
                    fields={[
                        { name: "search", type: "search", placeholder: "Search name, slug or type...", showInToolbar: true },
                        ...(showModuleSelect ? [{ name: "module_key", type: "select", label: "Module", placeholder: "Select module", options: selectModuleOptions }] : []),
                        { name: "status", type: "select", label: "Status", placeholder: "All statuses", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
                    ]}
                    filters={{ search, status, module_key: activeModule }}
                    setFilters={updateFilters}
                    manual={false}
                    onSearch={submitSearch}
                    onReset={resetFilters}
                    debounceMs={400}
                />
                <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-8">#</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Options</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <SkeletonTable rows={5} cols={7} actions={2} />
                            ) : attributes.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-16 text-center text-slate-400">
                                        No attributes yet for this module.
                                        {canAddAttribute ? (
                                            <>
                                                {" "}
                                                <button type="button" onClick={openCreateModal} className="text-blue-500 hover:underline">
                                                    Add one?
                                                </button>
                                            </>
                                        ) : null}
                                    </TableCell>
                                </TableRow>
                            ) : attributes.map((attribute, index) => (
                                <TableRow key={attribute.id}>
                                    <TableCell className="text-slate-400">{index + 1}</TableCell>
                                    <TableCell>
                                        <div className="font-medium">{attribute.name}</div>
                                        {attribute.placeholder && (
                                            <div className="text-xs text-slate-400">{attribute.placeholder}</div>
                                        )}
                                    </TableCell>
                                    <TableCell><TypeBadge type={attribute.type} /></TableCell>

                                    <TableCell>
                                        {OPTION_TYPES.includes(attribute.type) ? (
                                            <Button
                                                asChild
                                                className="h-8 bg-teal-600 px-3 text-white hover:bg-teal-700"
                                            >
                                                <Link to={`/admin/attributes/${attribute.id}/options`}>
                                                    Manage Options ({attribute.options_count ?? attribute.options?.length ?? 0})
                                                </Link>
                                            </Button>
                                        ) : (
                                            <span className="text-sm text-slate-400">-</span>
                                        )}
                                    </TableCell>
                                    <TableCell><StatusBadge status={attribute.status} /></TableCell>
                                    <TableCell>
                                        <div className="flex justify-end gap-1">
                                            {canEditAttribute ? (
                                                <TableEditButton
                                                    className="h-7"
                                                    title="Edit attribute"
                                                    onClick={() => openEditModal(attribute)}
                                                />
                                            ) : null}
                                            {canDeleteAttribute ? (
                                                <TableDeleteButton
                                                    className="h-7"
                                                    title="Delete attribute"
                                                    onClick={() => deleteAttribute(attribute)}
                                                />
                                            ) : null}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}
