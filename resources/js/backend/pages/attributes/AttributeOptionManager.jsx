import { ArrowLeft, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import SkeletonTable from "@backend/components/skeletons/SkeletonTable";
import { Button } from "@backend/components/ui/button";
import { TableDeleteButton, TableEditButton } from "@backend/components/ui/buttons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@backend/components/ui/table";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { attributeService } from "@backend/services/attributeService";
import { toastNotify } from "@backend/utils/toast";

const BOOL_OPTIONS = [
    { value: "true",  label: "Active" },
    { value: "false", label: "Inactive" },
];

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

function buildOptionFields() {
    return [
        { name: "label",      label: "Label",   type: "text",   required: true,  placeholder: "e.g. Red, Free Shipping" },
        { name: "icon",       label: "Icon",    type: "icon",   required: false, placeholder: "Choose icon" },
        { name: "sort_order", label: "Sort",    type: "number", required: false },
        { name: "status",     label: "Status",  type: "radio",  required: true,  options: BOOL_OPTIONS },
    ];
}

function buildOptionInitialData(option = null) {
    return {
        label:      option?.label ?? "",
        icon:       option?.icon ?? "",
        sort_order: String(option?.sort_order ?? 0),
        status:     String(option?.status ?? true),
    };
}

function normalizeOptionPayload(vals) {
    return {
        label:      vals.label,
        value:      optionValue(vals.label),
        icon:       vals.icon || null,
        color:      null,
        sort_order: parseInt(vals.sort_order) || 0,
        status:     vals.status === "true",
    };
}

function optionValue(label) {
    return String(label || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export default function AttributeOptionManager() {
    const { attributeId } = useParams();
    const confirmModal = useConfirmAlertModalHook();
    const can = useCan();

    const [attribute, setAttribute] = useState(null);
    const [loading, setLoading] = useState(true);

    const backPath = attribute ? `/admin/attributes?module=${attribute.module_key}` : "/admin/attributes";
    const moduleLabel = attribute ? formatModuleLabel(attribute.module_key) : "";
    const moduleSlug = normalizeModuleSlug(attribute?.module_key);
    const canAddOption = Boolean(attribute) && (can("attributes-add") || can(`${moduleSlug}-attributes-add`));
    const canEditOption = Boolean(attribute) && (can("attributes-edit") || can(`${moduleSlug}-attributes-edit`));
    const canDeleteOption = Boolean(attribute) && (can("attributes-delete") || can(`${moduleSlug}-attributes-delete`));

    useEffect(() => {
        loadAttribute();
    }, [attributeId]);

    async function loadAttribute() {
        setLoading(true);

        try {
            const res = await attributeService.show(attributeId);
            setAttribute(res.data?.data || null);
        } catch {
            toastNotify.error("Failed to load attribute options");
        } finally {
            setLoading(false);
        }
    }

    function updateOptions(options) {
        setAttribute((current) => current ? {
            ...current,
            options,
            options_count: options.length,
        } : current);
    }

    function openOptionCreateModal() {
        if (!attribute || !canAddOption) return;

        openFormModal({
            mode: "create",
            title: `Add Option: ${attribute.name}`,
            buttonName: "Add Option",
            initialData: buildOptionInitialData(),
            fields: buildOptionFields(),
            onSubmit: async ({ inputValues }) => {
                const res = await attributeService.createOption(attribute.id, normalizeOptionPayload(inputValues));
                updateOptions([...(attribute.options || []), res.data.data]);
                toastNotify.success("Attribute option added");
            },
        });
    }

    function openOptionEditModal(option) {
        if (!attribute || !canEditOption) return;

        openFormModal({
            mode: "edit",
            title: `Edit Option: ${option.label}`,
            buttonName: "Save Changes",
            initialData: buildOptionInitialData(option),
            fields: buildOptionFields(),
            onSubmit: async ({ inputValues }) => {
                const res = await attributeService.updateOption(attribute.id, option.id, normalizeOptionPayload(inputValues));
                updateOptions((attribute.options || []).map((item) => item.id === option.id ? res.data.data : item));
                toastNotify.success("Attribute option updated");
            },
        });
    }

    async function deleteOption(option) {
        if (!attribute || !canDeleteOption) return;

        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Attribute Option",
            message: `Delete "${option.label}" from "${attribute.name}"?`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await attributeService.destroyOption(attribute.id, option.id);
            updateOptions((attribute.options || []).filter((item) => item.id !== option.id));
            toastNotify.success("Attribute option deleted");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete attribute option");
        } finally {
            confirmModal.handleAlertClose();
        }
    }

    return (
        <>
            <div className="space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                        <Link to={backPath} className="mb-1 flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600">
                            <ArrowLeft size={13} /> Attributes
                        </Link>
                        <h1 className="text-2xl font-semibold">
                            {attribute ? `${attribute.name} Options` : "Attribute Options"}
                        </h1>
                        <p className="text-sm text-slate-500">
                            {attribute
                                ? `${moduleLabel} attribute selectable options.`
                                : "Manage selectable options for this attribute."}
                        </p>
                    </div>
                    {canAddOption ? (
                        <Button onClick={openOptionCreateModal} disabled={!attribute || loading} className="gap-2">
                            <Plus size={16} /> Add New Option
                        </Button>
                    ) : null}
                </div>

                <div className="rounded border bg-white">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-8">#</TableHead>
                                <TableHead>Label</TableHead>
                                <TableHead>Icon</TableHead>
                                <TableHead>Sort</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <SkeletonTable rows={5} cols={6} actions={2} />
                            ) : !attribute ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-12 text-center text-slate-400">
                                        Attribute not found.
                                    </TableCell>
                                </TableRow>
                            ) : (attribute.options || []).length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-12 text-center text-slate-400">
                                        No options added yet.
                                        {canAddOption ? (
                                            <>
                                                {" "}
                                                <button type="button" onClick={openOptionCreateModal} className="text-blue-500 hover:underline">
                                                    Add one?
                                                </button>
                                            </>
                                        ) : null}
                                    </TableCell>
                                </TableRow>
                            ) : attribute.options.map((option, index) => (
                                <TableRow key={option.id}>
                                    <TableCell className="text-slate-400">{index + 1}</TableCell>
                                    <TableCell className="font-medium">{option.label}</TableCell>
                                    <TableCell className="text-slate-500">
                                        {option.icon ? (
                                            <span className="inline-flex items-center gap-2">
                                                <DynamicIcon name={option.icon} size={16} />
                                                {option.icon}
                                            </span>
                                        ) : "-"}
                                    </TableCell>
                                    <TableCell>{option.sort_order ?? 0}</TableCell>
                                    <TableCell><StatusBadge status={option.status} /></TableCell>
                                    <TableCell>
                                        <div className="flex justify-end gap-1">
                                            {canEditOption ? (
                                                <TableEditButton
                                                    className="h-7"
                                                    title="Edit option"
                                                    onClick={() => openOptionEditModal(option)}
                                                />
                                            ) : null}
                                            {canDeleteOption ? (
                                                <TableDeleteButton
                                                    className="h-7"
                                                    title="Delete option"
                                                    onClick={() => deleteOption(option)}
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
