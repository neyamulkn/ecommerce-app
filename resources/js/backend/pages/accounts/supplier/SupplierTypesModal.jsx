import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { supplierService } from "@backend/services/supplierService";
import { toastNotify } from "@backend/utils/toast";

import { invalidateSupplierTypes } from "./supplierTypeOptions";

export default function SupplierTypesModal({ open, onClose, onChanged }) {
    const confirm = useConfirmAlertModalHook();
    const [rows, setRows] = useState([]);
    const [name, setName] = useState("");
    const [editing, setEditing] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [savingId, setSavingId] = useState(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await supplierService.types();
            setRows(response.data?.data?.items || []);
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Unable to load supplier types.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (open) {
            setName("");
            setEditing(null);
            setError("");
            load();
        }
    }, [load, open]);

    const notifyChanged = async () => {
        invalidateSupplierTypes();
        await load();
        await onChanged?.();
    };

    const save = async (event) => {
        event.preventDefault();
        const value = name.trim();
        if (!value) {
            setError("Supplier type name is required.");
            return;
        }

        setSaving(true);
        setError("");
        try {
            if (editing) {
                await supplierService.updateType(editing.id, {
                    name: value,
                    is_active: editing.is_active,
                    sort_order: editing.sort_order,
                });
            } else {
                await supplierService.createType({ name: value });
            }

            toastNotify.success(`Supplier type ${editing ? "updated" : "added"} successfully.`);
            setName("");
            setEditing(null);
            await notifyChanged();
        } catch (requestError) {
            const message = requestError.response?.data?.errors?.name?.[0]
                || requestError.response?.data?.message
                || "Unable to save supplier type.";
            setError(message);
        } finally {
            setSaving(false);
        }
    };

    const startEdit = (type) => {
        setEditing(type);
        setName(type.name);
        setError("");
    };

    const toggle = async (type) => {
        setSavingId(type.id);
        try {
            await supplierService.updateType(type.id, {
                name: type.name,
                is_active: !type.is_active,
                sort_order: type.sort_order,
            });
            await notifyChanged();
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Unable to update supplier type.");
        } finally {
            setSavingId(null);
        }
    };

    const remove = async (type) => {
        const accepted = await confirm.configAlertModal({
            title: "Delete Supplier Type",
            message: `Delete "${type.name}"? Types assigned to suppliers must be deactivated instead.`,
            type: "danger",
            confirmText: "Delete Type",
            cancelText: "Keep Type",
        });
        if (!accepted) return;

        setSavingId(type.id);
        try {
            await supplierService.removeType(type.id);
            toastNotify.success("Supplier type deleted successfully.");
            if (editing?.id === type.id) {
                setEditing(null);
                setName("");
            }
            await notifyChanged();
        } catch (requestError) {
            toastNotify.error(
                requestError.response?.data?.errors?.type?.[0]
                || requestError.response?.data?.message
                || "Unable to delete supplier type.",
            );
        } finally {
            setSavingId(null);
            confirm.handleAlertClose();
        }
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
                <DialogContent className="max-h-[90vh] w-[min(720px,calc(100vw-2rem))] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Manage Supplier Types</DialogTitle>
                    </DialogHeader>

                    <form onSubmit={save} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <label className="text-sm font-medium text-slate-700">
                            {editing ? "Edit Supplier Type" : "New Supplier Type"}
                        </label>
                        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                            <input
                                autoFocus
                                maxLength={190}
                                value={name}
                                placeholder="Example: Cruise Operator"
                                onChange={(event) => setName(event.target.value)}
                                className={`h-10 flex-1 rounded-lg border bg-white px-3 text-sm outline-none focus:border-cPrimary400 ${error ? "border-rose-300" : "border-slate-200"}`}
                            />
                            {editing ? (
                                <Button type="button" variant="outline" disabled={saving} onClick={() => { setEditing(null); setName(""); setError(""); }}>
                                    Cancel Edit
                                </Button>
                            ) : null}
                            <Button type="submit" disabled={saving}>
                                {saving ? <LoaderCircle size={15} className="animate-spin" /> : editing ? <Pencil size={15} /> : <Plus size={15} />}
                                {saving ? "Saving..." : editing ? "Update Type" : "Add Type"}
                            </Button>
                        </div>
                        {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
                    </form>

                    <DataTable
                        className="rounded-lg"
                        columns={[
                            { label: "#", width: "55px" },
                            { label: "Supplier Type", minWidth: "220px" },
                            { label: "Key", minWidth: "150px" },
                            { label: "Status", width: "120px" },
                            { label: "Actions", width: "130px", className: "text-center" },
                        ]}
                        data={rows}
                        loading={loading}
                        notFoundMessage="No supplier types found."
                        renderRow={(type, index) => (
                            <DataTableRow key={type.id} className={!type.is_active ? "bg-slate-50" : ""}>
                                <DataTableCell className="text-slate-400">{index + 1}</DataTableCell>
                                <DataTableCell>
                                    <p className="font-medium text-slate-900">{type.name}</p>
                                </DataTableCell>
                                <DataTableCell className="text-slate-500">{type.key}</DataTableCell>
                                <DataTableCell>
                                    <button
                                        type="button"
                                        disabled={savingId === type.id}
                                        onClick={() => toggle(type)}
                                        className={`rounded-full px-2.5 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${type.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                                    >
                                        {savingId === type.id ? "Saving..." : type.is_active ? "Active" : "Inactive"}
                                    </button>
                                </DataTableCell>
                                <DataTableCell className="text-center">
                                    <div className="flex justify-center gap-1.5">
                                        <Button type="button" variant="outline" title="Edit supplier type" disabled={savingId === type.id} onClick={() => startEdit(type)} className="h-8 w-8 p-0">
                                            <Pencil size={14} />
                                        </Button>
                                        <Button type="button" variant="outline" title="Delete supplier type" disabled={savingId === type.id} onClick={() => remove(type)} className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700">
                                            <Trash2 size={14} />
                                        </Button>
                                    </div>
                                </DataTableCell>
                            </DataTableRow>
                        )}
                    />
                </DialogContent>
            </Dialog>

            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </>
    );
}
