import { Eye, EyeOff, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import { Button } from "@backend/components/ui/button";
import { TableEditButton } from "@backend/components/ui/buttons";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { DynamicFormModal } from "@backend/modal/DynamicFormModal";
import { settingOptionService } from "@backend/services/settingOptionService";
import { toastNotify } from "@backend/utils/toast";

const EMPTY_ARRAY = [];
const DEFAULT_FIELD_KEYS = ["name", "color", "icon", "sort_order", "is_default", "status"];
const DEFAULT_TABLE_COLUMNS = ["index", "option", "key", "sort_order", "status", "actions"];

export default function SettingOptionsManager({
    module,
    group,
    title = "Options",
    description = "Manage reusable settings options.",
    fields = EMPTY_ARRAY,
    tableColumns = DEFAULT_TABLE_COLUMNS,
    layout = "table",
    canManage = true,
    className = "",
    onChanged,
}) {
    const confirmModal = useConfirmAlertModalHook();
    const groupConfig = useMemo(() => normalizeGroup({ group, title, description }), [description, group, title]);
    const activeGroup = groupConfig?.group || "";
    const activeFields = fields;
    const showVisual = fieldConfigIncludes(activeFields, "color") || fieldConfigIncludes(activeFields, "icon");
    const [loading, setLoading] = useState(true);
    const [savingKey, setSavingKey] = useState("");
    const [rows, setRows] = useState(EMPTY_ARRAY);
    const [modalFormContent, setModalFormContent] = useState(() => defaultModalContent());

    const loadOptions = useCallback(async () => {
        if (!activeGroup) {
            setRows(EMPTY_ARRAY);
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            const response = await settingOptionService.list({ module, groups: [activeGroup] });
            setRows(response.data?.data?.items || []);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load setting options");
        } finally {
            setLoading(false);
        }
    }, [activeGroup, module]);

    useEffect(() => {
        loadOptions();
    }, [loadOptions]);

    const notifyChanged = useCallback(async () => {
        await loadOptions();
        if (typeof onChanged === "function") {
            await onChanged();
        }
    }, [loadOptions, onChanged]);

    const openCreateModal = () => {
        if (!canManage) {
            toastNotify.error("You do not have permission to edit these settings.");
            return;
        }

        setModalFormContent({
            modalOpen: true,
            mode: "create",
            title: `Add ${groupConfig.title || humanize(activeGroup)}`,
            fields: optionFields(groupConfig, activeFields, "create"),
            initialData: emptyOption(activeGroup, activeFields),
            buttonName: "Save",
            maxWidth: "sm:max-w-xl",
            formColumns: 2,
        });
    };

    const startEdit = (option) => {
        setModalFormContent({
            modalOpen: true,
            mode: "edit",
            title: `Edit ${option.name || "Option"}`,
            fields: optionFields(groupConfig, activeFields, "edit"),
            initialData: {
                id: option.id,
                group: option.group,
                key: option.key,
                name: option.name || "",
                color: option.color || "#64748b",
                icon: option.icon || "",
                is_default: option.is_default ? "1" : "0",
                status: option.is_active ? "1" : "0",
                sort_order: option.sort_order ?? "",
                ...metadataInitialData(option.metadata, activeFields),
            },
            buttonName: "Save Changes",
            maxWidth: "sm:max-w-xl",
            formColumns: 2,
        });
    };

    const submitOptionModal = async ({ mode, inputValues }) => {
        const existingMetadata = mode === "edit"
            ? rows.find((option) => Number(option.id) === Number(inputValues.id))?.metadata
            : null;
        const payload = optionPayload(inputValues, { module }, activeFields, existingMetadata);

        if (!payload.name) {
            toastNotify.error("Option name is required.");
            return { status: false };
        }

        const response = mode === "edit"
            ? await settingOptionService.update(inputValues.id, payload)
            : await settingOptionService.create(payload);

        toastNotify.success(response.data?.message || "Setting option saved.");
        await notifyChanged();

        return { status: true };
    };

    const toggleOption = async (option) => {
        if (!canManage || option.is_system) {
            return;
        }

        setSavingKey(`${option.group}:${option.id}:toggle`);

        try {
            await settingOptionService.update(option.id, {
                key: option.key,
                name: option.name,
                color: option.color,
                is_active: !option.is_active,
                sort_order: option.sort_order,
            });
            await notifyChanged();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update setting option");
        } finally {
            setSavingKey("");
        }
    };

    const deleteOption = async (option) => {
        if (!canManage) {
            return;
        }

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Setting Option",
            message: `Delete "${option.name}"? Used options should be deactivated instead.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        setSavingKey(`${option.group}:${option.id}:delete`);

        try {
            const response = await settingOptionService.remove(option.id);
            toastNotify.success(response.data?.message || "Setting option deleted.");
            await notifyChanged();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete setting option");
        } finally {
            setSavingKey("");
            confirmModal.handleAlertClose();
        }
    };

    return (
        <>
            <div className={`space-y-6 ${className}`}>
                <SettingOptionGroup
                    canManage={canManage}
                    group={groupConfig}
                    loading={loading}
                    rows={rows}
                    savingKey={savingKey}
                    showVisual={showVisual}
                    tableColumns={tableColumns}
                    layout={layout}
                    onCreate={openCreateModal}
                    onDelete={deleteOption}
                    onStartEdit={startEdit}
                    onToggle={toggleOption}
                />
            </div>

            <DynamicFormModal
                modalFormContent={modalFormContent}
                setModalFormContent={setModalFormContent}
                submitModalForm={submitOptionModal}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}

function SettingOptionGroup({ canManage, group, loading, rows, savingKey, showVisual, tableColumns, layout, onCreate, onDelete, onStartEdit, onToggle }) {
    if (layout === "cards") {
        return (
            <SettingOptionCard
                canManage={canManage}
                group={group}
                loading={loading}
                rows={rows}
                savingKey={savingKey}
                onCreate={onCreate}
                onDelete={onDelete}
                onStartEdit={onStartEdit}
            />
        );
    }

    return (
        <section className="space-y-3">
            <div className="rounded-t-lg border border-b-0 common-border-color bg-white p-4 shadow-sales-report">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <h3 className="text-base font-semibold text-slate-950">{group.title || humanize(group.group)}</h3>
                        {group.description ? <p className="mt-1 text-sm text-muted-foreground">{group.description}</p> : null}
                    </div>
                    {canManage ? (
                        <Button type="button" title={`Add ${group.title || humanize(group.group)}`} onClick={onCreate} className="gap-2 sm:self-center">
                            <Plus size={16} />
                            Add Option
                        </Button>
                    ) : null}
                </div>
            </div>
            <SettingOptionTable
                canManage={canManage}
                loading={loading}
                rows={rows}
                savingKey={savingKey}
                showVisual={showVisual}
                tableColumns={tableColumns}
                onDelete={onDelete}
                onStartEdit={onStartEdit}
                onToggle={onToggle}
            />
        </section>
    );
}

function SettingOptionCard({ canManage, group, loading, rows, savingKey, onCreate, onDelete, onStartEdit }) {
    const sortedRows = useMemo(
        () => [...rows].sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || String(a.name || "").localeCompare(String(b.name || ""))),
        [rows]
    );
    const activeCount = sortedRows.filter((option) => option.is_active).length;

    return (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-950">{group.title || humanize(group.group)}</h3>
                        {!loading && activeCount < sortedRows.length ? (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                                {activeCount}/{sortedRows.length} active
                            </span>
                        ) : null}
                    </div>
                    {group.description ? <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{group.description}</p> : null}
                </div>
                {canManage ? (
                    <button
                        type="button"
                        title={`Add ${group.title || humanize(group.group)}`}
                        onClick={onCreate}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700"
                    >
                        <Plus size={14} />
                        Add
                    </button>
                ) : null}
            </div>

            <div className="mt-4 flex min-h-10 flex-wrap items-center gap-2">
                {loading ? (
                    Array.from({ length: 5 }).map((_, index) => (
                        <span key={index} className="h-8 w-24 animate-pulse rounded-full bg-slate-100" />
                    ))
                ) : sortedRows.length > 0 ? (
                    sortedRows.map((option) => (
                        <OptionTag
                            key={option.id}
                            canManage={canManage}
                            option={option}
                            savingKey={savingKey}
                            onDelete={onDelete}
                            onStartEdit={onStartEdit}
                        />
                    ))
                ) : (
                    <div className="flex w-full items-center justify-between gap-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2">
                        <span className="text-sm text-muted-foreground">No options added.</span>
                        {canManage ? (
                            <button
                                type="button"
                                title={`Add ${group.title || humanize(group.group)}`}
                                onClick={onCreate}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-700"
                            >
                                <Plus size={13} />
                                Add first option
                            </button>
                        ) : null}
                    </div>
                )}
            </div>
        </section>
    );
}

function OptionTag({ canManage, option, savingKey, onDelete, onStartEdit }) {
    const deleting = savingKey === `${option.group}:${option.id}:delete`;
    const color = isHexColor(option.color) ? option.color : "#64748b";
    const inactiveClass = option.is_active ? "" : "opacity-55 grayscale";
    const behavior = option.metadata?.follow_up_behavior;

    return (
        <span
            className={`group inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${inactiveClass}`}
            style={{
                backgroundColor: `${color}12`,
                borderColor: `${color}45`,
                color,
            }}
        >
            <button
                type="button"
                title="Edit option"
                disabled={!canManage}
                onClick={() => onStartEdit(option)}
                className="inline-flex min-w-0 items-center gap-1.5 rounded-full text-left disabled:cursor-default"
            >
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/80">
                    {option.icon ? <DynamicIcon name={option.icon} size={12} /> : <span className="size-2 rounded-full" style={{ backgroundColor: color }} />}
                </span>
                <span className="max-w-44 truncate">{option.name}</span>
            </button>
            {behavior ? <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold">{humanize(behavior)}</span> : null}
            {!option.is_active ? <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold">Inactive</span> : null}
            {option.is_system ? <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold">System</span> : null}
            {canManage ? (
                <span className="ml-0.5 inline-flex items-center gap-0.5">
                    <button
                        type="button"
                        title="Edit option"
                        onClick={() => onStartEdit(option)}
                        className="flex size-5 items-center justify-center rounded-full bg-white/80 transition hover:bg-white"
                    >
                        <Pencil size={11} />
                    </button>
                    <button
                        type="button"
                        title="Delete option"
                        disabled={option.is_system || deleting}
                        onClick={() => onDelete(option)}
                        className="flex size-5 items-center justify-center rounded-full bg-white/80 text-red-600 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {deleting ? <LoaderCircle size={11} className="animate-spin" /> : <Trash2 size={11} />}
                    </button>
                </span>
            ) : null}
        </span>
    );
}

function SettingOptionTable({ canManage, loading, rows, savingKey, showVisual, tableColumns, onDelete, onStartEdit, onToggle }) {
    return (
        <DataTable
            columns={resolveTableColumns(tableColumns)}
            data={rows}
            loading={loading}
            className="rounded-b-lg"
            renderRow={(option, index) => (
                <OptionRow
                    key={option.id}
                    canManage={canManage}
                    index={index}
                    option={option}
                    savingKey={savingKey}
                    showVisual={showVisual}
                    tableColumns={tableColumns}
                    onDelete={onDelete}
                    onStartEdit={onStartEdit}
                    onToggle={onToggle}
                />
            )}
            notFoundMessage="No options added."
        />
    );
}

function OptionRow({ canManage, index, option, savingKey, showVisual, tableColumns, onDelete, onStartEdit, onToggle }) {
    const toggling = savingKey === `${option.group}:${option.id}:toggle`;
    const deleting = savingKey === `${option.group}:${option.id}:delete`;
    const visibleColumns = new Set(tableColumns);

    return (
        <DataTableRow className={!option.is_active ? "bg-slate-50/70" : ""}>
            {visibleColumns.has("index") ? <DataTableCell className="text-slate-400">{index + 1}</DataTableCell> : null}
            {visibleColumns.has("option") ? <DataTableCell>
                <div className="flex min-w-0 items-center gap-2">
                    {showVisual ? (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border" style={{ backgroundColor: `${option.color || "#64748b"}18`, color: option.color || "#64748b" }}>
                            {option.icon ? <DynamicIcon name={option.icon} size={15} /> : <span className="size-2 rounded-full" style={{ backgroundColor: option.color || "#64748b" }} />}
                        </span>
                    ) : null}
                    <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900">{option.name}</div>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                            {option.is_system ? <span className="rounded bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">System</span> : null}
                        </div>
                    </div>
                </div>
            </DataTableCell> : null}
            {visibleColumns.has("key") ? <DataTableCell>{option.key}</DataTableCell> : null}
            {visibleColumns.has("sort_order") ? <DataTableCell>{option.sort_order ?? 0}</DataTableCell> : null}
            {visibleColumns.has("status") ? <DataTableCell>
                <StatusPill active={option.is_active} disabled={!canManage || option.is_system || toggling} loading={toggling} onClick={() => onToggle(option)} />
            </DataTableCell> : null}

            {visibleColumns.has("actions") ? <DataTableCell className="text-center">
                {canManage ? (
                    <div className="flex items-center justify-center gap-2">
                        <TableEditButton type="button" title="Edit option" onClick={() => onStartEdit(option)}>
                            Edit
                        </TableEditButton>
                        <Button type="button" variant="outline" title="Delete option" disabled={option.is_system || deleting} onClick={() => onDelete(option)} className="h-8 w-8 p-0 text-red-600 hover:text-red-700">
                            {deleting ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        </Button>
                    </div>
                ) : (
                    <span className="text-sm text-muted-foreground">-</span>
                )}
            </DataTableCell> : null}
        </DataTableRow>
    );
}

function StatusPill({ active, disabled, loading, onClick }) {
    return (
        <button
            type="button"
            title={active ? "Disable option" : "Enable option"}
            disabled={disabled}
            onClick={onClick}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${active ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
        >
            {loading ? <LoaderCircle size={12} className="animate-spin" /> : active ? <Eye size={12} /> : <EyeOff size={12} />}
            {active ? "Active" : "Inactive"}
        </button>
    );
}

function resolveTableColumns(columns = DEFAULT_TABLE_COLUMNS) {
    const definitions = {
        index: { label: "#", width: "50px" },
        option: { label: "Option", width: "220px" },
        key: { label: "Key", width: "170px" },
        sort_order: { label: "Sort", width: "80px" },
        status: { label: "Status", width: "120px" },
        actions: { label: "Action", width: "150px", className: "text-center" },
    };

    return columns.map((column) => definitions[column]).filter(Boolean);
}

function optionFields(group, fieldConfig = EMPTY_ARRAY, mode = "create") {
    const configuredFields = resolveOptionFields(fieldConfig).filter((field) => (
        mode === "edit" ? field.showOnEdit !== false : field.showOnCreate !== false
    ));

    return [
        { name: "id", type: "text", label: "ID", wrapperClassName: "hidden" },
        {
            name: "group",
            type: "select",
            label: "Group",
            required: true,
            options: [{ value: group.group, label: group.title || humanize(group.group) }],
            colSpan: 2,
            wrapperClassName: "hidden",
        },
        ...configuredFields,
    ];
}

function resolveOptionFields(fieldConfig) {
    if (!fieldConfig || (Array.isArray(fieldConfig) && fieldConfig.length === 0)) {
        return DEFAULT_FIELD_KEYS.map((key) => optionField(key)).filter(Boolean);
    }

    if (Array.isArray(fieldConfig)) {
        return fieldConfig
            .map((field) => {
                if (typeof field === "string") {
                    return optionField(field);
                }

                const baseField = optionField(field?.name);
                return baseField ? { ...baseField, ...field } : field;
            })
            .filter(Boolean);
    }

    if (typeof fieldConfig === "object") {
        return DEFAULT_FIELD_KEYS
            .filter((key) => fieldConfig[key] !== false)
            .map((key) => {
                const baseField = optionField(key);
                return typeof fieldConfig[key] === "object" ? { ...baseField, ...fieldConfig[key] } : baseField;
            })
            .filter(Boolean);
    }

    return DEFAULT_FIELD_KEYS.map((key) => optionField(key)).filter(Boolean);
}

function fieldConfigIncludes(fieldConfig, name) {
    if (!fieldConfig || (Array.isArray(fieldConfig) && fieldConfig.length === 0)) {
        return DEFAULT_FIELD_KEYS.includes(name);
    }

    if (Array.isArray(fieldConfig)) {
        return fieldConfig.some((field) => field === name || field?.name === name);
    }

    if (typeof fieldConfig === "object") {
        return fieldConfig[name] !== false;
    }

    return DEFAULT_FIELD_KEYS.includes(name);
}

function optionField(name) {
    const fields = {
        name: {
            name: "name",
            type: "text",
            label: "Name",
            placeholder: "Option name",
            required: true,
            maxLength: 190,
            colSpan: 2,
        },
        color: {
            name: "color",
            type: "color",
            label: "Color",
            placeholder: "#64748b",
            pattern: "^#[0-9a-fA-F]{6}$",
            required: true,
        },
        icon: {
            name: "icon",
            type: "icon",
            label: "Icon",
            placeholder: "Select icon",
        },
        sort_order: {
            name: "sort_order",
            type: "number",
            label: "Sort Order",
            min: 0,
            max: 10000,
            showOnCreate: false,
        },
        status: {
            name: "status",
            type: "select",
            label: "Status",
            required: true,
            showOnCreate: false,
            options: [
                { value: "1", label: "Active" },
                { value: "0", label: "Inactive" },
            ],
        },
        is_default: {
            name: "is_default",
            type: "select",
            label: "Default",
            required: true,
            showOnCreate: false,
            options: [
                { value: "1", label: "Yes" },
                { value: "0", label: "No" },
            ],
        },
    };

    return fields[name] || null;
}

function defaultModalContent() {
    return {
        modalOpen: false,
        mode: "create",
        title: "Add Option",
        fields: [],
        initialData: {},
        buttonName: "Save",
        maxWidth: "sm:max-w-xl",
        formColumns: 2,
    };
}

function emptyOption(group, fieldConfig = []) {
    return {
        id: null,
        group: group || "",
        name: "",
        color: "#64748b",
        icon: "",
        is_default: "0",
        sort_order: "",
        status: "1",
        ...metadataInitialData(null, fieldConfig),
    };
}

function normalizeGroup(group) {
    if (typeof group === "string") {
        return {
            group,
            title: humanize(group),
            description: "",
        };
    }

    return {
        group: group.group,
        title: group.title || humanize(group.group),
        description: group.description || "",
        fields: group.fields,
        icon: group.icon,
    };
}

function optionPayload(source, extras = {}, fieldConfig = [], existingMetadata = null) {
    const sortOrder = source?.sort_order;
    const metadataFields = resolveOptionFields(fieldConfig).filter((field) => field?.metadataKey);
    const metadata = metadataFields.reduce((values, field) => {
        if (!fieldDependencyMatches(field, source)) {
            delete values[field.metadataKey];
            return values;
        }

        const value = source?.[field.name];
        if (value === "" || value === undefined || value === null) {
            delete values[field.metadataKey];
        } else {
            values[field.metadataKey] = value;
        }

        return values;
    }, { ...(existingMetadata || {}) });

    return {
        ...extras,
        group: source?.group,
        name: String(source?.name || "").trim(),
        color: isHexColor(source?.color) ? source.color : "#64748b",
        icon: String(source?.icon || "").trim() || null,
        is_default: String(source?.is_default ?? "0") === "1",
        is_active: String(source?.status ?? "1") === "1",
        sort_order: sortOrder === "" || sortOrder === undefined || sortOrder === null
            ? undefined
            : Number(sortOrder),
        ...(source?.key ? { key: source.key } : {}),
        ...(metadataFields.length > 0 ? { metadata } : {}),
    };
}

function metadataInitialData(metadata, fieldConfig) {
    return resolveOptionFields(fieldConfig)
        .filter((field) => field?.metadataKey)
        .reduce((values, field) => {
            values[field.name] = metadata?.[field.metadataKey] ?? field.default ?? "";
            return values;
        }, {});
}

function fieldDependencyMatches(field, values) {
    if (!field?.onDepend) {
        return true;
    }

    const current = values?.[field.onDepend.dependField];
    const expected = String(field.onDepend.value);

    return Array.isArray(current)
        ? current.map(String).includes(expected)
        : String(current ?? "") === expected;
}

function humanize(value) {
    return String(value || "")
        .replace(/[_-]+/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function isHexColor(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value || ""));
}
