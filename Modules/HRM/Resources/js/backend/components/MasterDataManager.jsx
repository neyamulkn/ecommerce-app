import { Edit3, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState, IconChip } from "./PageChrome";

/**
 * Generic CRUD manager for simple HRM lookup tables (departments, designations,
 * branches, employment types, salary grades, shifts) that all share the same
 * list + create/edit-modal + delete shape but differ only in fields/columns.
 */
export default function MasterDataManager({ title, description, icon: Icon, service, fields, columns, buildInitialData, itemLabel = (item) => item.name, transformSubmit = (values) => values, onChanged }) {
    const can = useCan();
    const canManage = can("hrm-settings-edit");
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const confirmModal = useConfirmAlertModalHook();

    const load = () => {
        setLoading(true);
        service.list()
            .then((response) => setItems(response.data?.data || []))
            .catch(() => toastNotify.error(`Failed to load ${title.toLowerCase()}`))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const openModal = (item = null) => {
        const modalFields = item
            ? fields
            : fields.filter((field) => field.name !== "is_active");

        openFormModal({
            mode: item ? "edit" : "create",
            title: item ? `Edit ${title}` : `Add ${title}`,
            buttonName: item ? "Save" : "Create",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: item ? buildInitialData(item) : buildInitialData(null),
            fields: modalFields,
            onSubmit: async ({ inputValues }) => {
                const payload = transformSubmit(inputValues);

                try {
                    const response = item
                        ? await service.update(item.id, payload)
                        : await service.create(payload);
                    toastNotify.success(response.data?.message || "Saved.");
                    load();
                    onChanged?.();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Save failed");
                    throw error;
                }
            },
        });
    };

    const remove = async (item) => {
        const confirmed = await confirmModal.configAlertModal({
            title: `Delete ${title}`,
            message: `Are you sure you want to delete "${itemLabel(item)}"?`,
            type: "danger",
            confirmText: "Yes, Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await service.destroy(item.id);
            toastNotify.success(`${title} deleted.`);
            load();
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "This item may still be in use.");
        }
        confirmModal.handleAlertClose();
    };

    return (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                    <IconChip icon={Icon} tone="bg-cPrimary50 text-cPrimary700" iconSize={16} />
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
                    </div>
                </div>
                {canManage && <Button type="button" size="sm" className="gap-1" onClick={() => openModal()}><Plus size={14} /> Add</Button>}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-100">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
                        <tr>
                            {columns.map((column) => <th key={column.key} className="px-4 py-2.5">{column.label}</th>)}
                            {canManage && <th className="px-4 py-2.5 text-right">Actions</th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr><td colSpan={columns.length + 1} className="px-4 py-4 text-center text-slate-400">Loading...</td></tr>
                        ) : items.length ? (
                            items.map((item) => (
                                <tr key={item.id} className="transition hover:bg-slate-50">
                                    {columns.map((column) => <td key={column.key} className="px-4 py-2.5 text-slate-600">{column.render ? column.render(item) : (item[column.key] ?? "-")}</td>)}
                                    {canManage && <td className="px-4 py-2.5 text-right">
                                        <div className="flex justify-end gap-1">
                                            <button type="button" title="Edit" onClick={() => openModal(item)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cPrimary600"><Edit3 size={14} /></button>
                                            <button type="button" title="Delete" onClick={() => remove(item)} className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={14} /></button>
                                        </div>
                                    </td>}
                                </tr>
                            ))
                        ) : (
                            <tr><td colSpan={columns.length + (canManage ? 1 : 0)} className="p-0"><EmptyState icon={Icon} title={`No ${title.toLowerCase()} yet`} description={canManage ? `Add your first ${title.toLowerCase().slice(0, -1) || title.toLowerCase()} to get started.` : `No ${title.toLowerCase()} have been configured.`} /></td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
