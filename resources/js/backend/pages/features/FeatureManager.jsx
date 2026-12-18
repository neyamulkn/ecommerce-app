import { Plus } from "lucide-react";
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

const FEATURE_TYPES = [
    { value: "checkbox", label: "Checkbox" },
    { value: "select",   label: "Select" },
    { value: "radio",    label: "Radio" },
];

const BOOL_OPTIONS = [
    { value: "true",  label: "Active" },
    { value: "false", label: "Inactive" },
];

const TYPE_COLORS = {
    select: "bg-purple-100 text-purple-700",
    checkbox: "bg-green-100 text-green-700",
    radio: "bg-orange-100 text-orange-700",
};

const OPTION_TYPES = ["select", "multi_select", "checkbox", "radio"];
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

function buildFeatureFields(moduleOptions = [], showModuleField = false) {
    const fields = [
        ...(showModuleField ? [{ name: "module_key", label: "Module", type: "module-select", required: true, options: moduleOptions }] : []),
        { name: "name",       label: "Name",           type: "text",   required: true, placeholder: "e.g. Facilities, Room Amenities" },
        { name: "type",       label: "Selection Type", type: "select", required: true, options: FEATURE_TYPES },
    ];

    return [
        ...fields,
        { name: "sort_order", label: "Sort Order",     type: "number", required: false },
        { name: "status",     label: "Status",         type: "radio",  required: true, options: BOOL_OPTIONS },
    ];
}

function buildInitialData(feature = null, moduleKey) {
    return {
        name:       feature?.name ?? "",
        type:       feature?.type ?? "checkbox",
        is_feature: String(true),
        sort_order: String(feature?.sort_order ?? 0),
        status:     String(feature?.status ?? true),
        module_key: feature?.module_key ?? moduleKey,
    };
}

export default function FeatureManager() {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [searchParams] = useSearchParams();

    const lockedModule = searchParams.get("module") || null;
    const [activeModule, setActiveModule] = useState(lockedModule ?? "");
    const moduleSlug = normalizeModuleSlug(activeModule);
    const showModuleSelect = !lockedModule;

    const [features, setFeatures] = useState([]);
    const { options: moduleOptions } = useModuleOptions();
    const [loading, setLoading] = useState(true);
    const selectModuleOptions = !activeModule || moduleOptions.some((module) => module.value === activeModule)
        ? moduleOptions
        : [{ value: activeModule, label: formatModuleLabel(activeModule) }, ...moduleOptions];
    const activeModuleLabel = selectModuleOptions.find((module) => module.value === activeModule)?.label ?? formatModuleLabel(activeModule);
    const showFormModuleSelect = showModuleSelect && selectModuleOptions.length > 1;
    const canFeatureAction = (action, moduleKey = activeModule) => {
        const slug = normalizeModuleSlug(moduleKey);

        return Boolean(moduleKey) && (can(`features-${action}`) || can(`${slug}-features-${action}`));
    };
    const canAddFeature = showModuleSelect
        ? selectModuleOptions.some((module) => canFeatureAction("add", module.value))
        : canFeatureAction("add");
    const canEditFeature = Boolean(activeModule) && (can("features-edit") || can(`${moduleSlug}-features-edit`));
    const canDeleteFeature = Boolean(activeModule) && (can("features-delete") || can(`${moduleSlug}-features-delete`));
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");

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
            setFeatures([]);
            setLoading(false);
            return;
        }

        loadFeatures(activeModule);
    }, [activeModule, status]);

    async function loadFeatures(moduleKey, nextFilters = { search, status }) {
        setLoading(true);
        try {
            const res = await attributeService.list(moduleKey, buildListParams(nextFilters));
            setFeatures(res.data?.data || []);
        } catch {
            toastNotify.error("Failed to load features");
        } finally {
            setLoading(false);
        }
    }

    function buildListParams(nextFilters = { search, status }) {
        return {
            is_feature: 1,
            search: nextFilters.search.trim() || undefined,
            status: nextFilters.status === "" ? undefined : nextFilters.status === "active",
        };
    }

    function submitSearch(nextFilters) {
        const moduleKey = nextFilters.module_key || activeModule;

        if (moduleKey) {
            loadFeatures(moduleKey, nextFilters);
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
        return {
            module_key: moduleKey,
            group_name: null,
            name: vals.name,
            type: OPTION_TYPES.includes(vals.type) ? vals.type : "checkbox",
            is_feature: true,
            placeholder: null,
            default_value: null,
            is_required: false,
            is_filterable: vals.is_filterable === "true",
            is_searchable: false,
            show_in_listing: vals.show_in_listing === "true",
            show_in_details: vals.show_in_details === "true",
            sort_order: parseInt(vals.sort_order) || 0,
            status: vals.status === "true",
        };
    }

    function openCreateModal() {
        if (!canAddFeature) return;

        openFormModal({
            mode: "create",
            title: "Add Feature",
            buttonName: "Add Feature",
            initialData: buildInitialData(null, activeModule),
            fields: buildFeatureFields(selectModuleOptions, showFormModuleSelect),
            onSubmit: async ({ inputValues }) => {
                const moduleKey = inputValues.module_key || activeModule;
                const payload = normalizePayload(inputValues, moduleKey);

                await attributeService.create(payload);
                if (moduleKey !== activeModule) {
                    setActiveModule(moduleKey);
                } else {
                    await loadFeatures(moduleKey);
                }

                toastNotify.success("Feature created");
            },
        });
    }

    function openEditModal(feature) {
        if (!canEditFeature) return;

        openFormModal({
            mode: "edit",
            title: `Edit "${feature.name}"`,
            buttonName: "Save Changes",
            initialData: buildInitialData(feature, activeModule),
            fields: buildFeatureFields(selectModuleOptions, showFormModuleSelect),
            onSubmit: async ({ inputValues }) => {
                const moduleKey = inputValues.module_key || activeModule;
                const payload = normalizePayload(inputValues, moduleKey);

                await attributeService.update(feature.id, payload);
                if (moduleKey !== activeModule) {
                    setActiveModule(moduleKey);
                } else {
                    await loadFeatures(moduleKey);
                }

                toastNotify.success("Feature updated");
            },
        });
    }

    async function deleteFeature(feature) {
        if (!canDeleteFeature) return;

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Feature",
            message: `Delete "${feature.name}"? All saved options for this feature will also be removed.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await attributeService.destroy(feature.id);
            setFeatures((prev) => prev.filter((item) => item.id !== feature.id));
            toastNotify.success("Feature deleted");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete feature");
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
                                ? `${activeModuleLabel} Features`
                                : "Feature Manager"}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Manage feature and amenity groups. Add options like WiFi, Pool, Restaurant, or Airport pickup.
                        </p>
                    </div>
                    {canAddFeature ? (
                        <Button onClick={openCreateModal} className="gap-2">
                            <Plus size={16} /> Add New Feature
                        </Button>
                    ) : null}
                </div>

                <DataTableFilters
                    variant="dropdown"
                    title={`${activeModuleLabel || "Module"} Feature List`}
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
                            ) : features.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-16 text-center text-slate-400">
                                        No features yet for this module.{" "}
                                        {canAddFeature ? (
                                            <button type="button" onClick={openCreateModal} className="text-blue-500 hover:underline">
                                                Add one?
                                            </button>
                                        ) : null}
                                    </TableCell>
                                </TableRow>
                            ) : features.map((feature, index) => (
                                <TableRow key={feature.id}>
                                    <TableCell className="text-slate-400">{index + 1}</TableCell>
                                    <TableCell>
                                        <div className="font-medium">{feature.name}</div>
                                    </TableCell>
                                    <TableCell><TypeBadge type={feature.type} /></TableCell>
                                    <TableCell>
                                        {OPTION_TYPES.includes(feature.type) ? (
                                            <Button asChild className="h-8 bg-teal-600 px-3 text-white hover:bg-teal-700">
                                                <Link to={`/admin/features/${feature.id}/options`}>
                                                    Manage Options ({feature.options_count ?? feature.options?.length ?? 0})
                                                </Link>
                                            </Button>
                                        ) : (
                                            <span className="text-sm text-slate-400">-</span>
                                        )}
                                    </TableCell>
                                    <TableCell><StatusBadge status={feature.status} /></TableCell>
                                    <TableCell>
                                        <div className="flex justify-end gap-1">
                                            {canEditFeature ? (
                                                <TableEditButton className="h-7" title="Edit feature" onClick={() => openEditModal(feature)} />
                                            ) : null}
                                            {canDeleteFeature ? (
                                                <TableDeleteButton className="h-7" title="Delete feature" onClick={() => deleteFeature(feature)} />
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

function normalizeModuleSlug(moduleKey) {
    return String(moduleKey || "")
        .trim()
        .replace(/_/g, "-");
}
