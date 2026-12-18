import { Loader2, MoreHorizontal, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import { Button } from "@backend/components/ui/button";
import { TableEditButton, TableMoreButton } from "@backend/components/ui/buttons";
import {
    Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@backend/components/ui/dialog";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { supportTicketService } from "../services/supportTicketService";

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm outline-none transition focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const labelClass = "mb-1.5 block text-fs14 font-medium text-cGray700 dark:text-cGray300";
const BLANK = { name: "", description: "", color: "#3b82f6", icon: "Tag", status: "active" };

export default function SupportTicketCategories() {
    const can = useCan();
    const canCreate = can("support-ticket-categories-create");
    const canEdit = can("support-ticket-categories-edit");
    const canDelete = can("support-ticket-categories-delete");
    const confirmModal = useConfirmAlertModalHook();
    const [items,   setItems]   = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal,   setModal]   = useState({ open: false, cat: null });
    const [form,    setForm]    = useState({ ...BLANK });
    const [saving,  setSaving]  = useState(false);

    const fetchItems = async () => {
        setLoading(true);
        try {
            const res = await supportTicketService.categories();
            setItems(res.data?.data || []);
        } catch (error) {
            setItems([]);
            toastNotify.error(error.response?.data?.message || "Could not load ticket categories.");
        }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchItems(); }, []);

    const openCreate = () => { if (!canCreate) return; setForm({ ...BLANK }); setModal({ open: true, cat: null }); };
    const openEdit   = (cat) => { if (!canEdit) return; setForm({ ...BLANK, ...cat }); setModal({ open: true, cat }); };
    const closeModal = (saved = false) => { setModal({ open: false, cat: null }); if (saved) fetchItems(); };

    const toggleStatus = async (item) => {
        if (!canEdit) return;
        const status = item.status === "active" ? "inactive" : "active";
        try { await supportTicketService.updateCategoryStatus(item.id, status); } catch (error) { toastNotify.error(error.response?.data?.message || "Status update failed."); return; }
        setItems(prev => prev.map(r => r.id === item.id ? { ...r, status } : r));
    };

    const deleteItem = async (item) => {
        if (!canDelete) return;
        const ok = await confirmModal.configAlertModal({ title: "Delete Category", message: `Delete "${item.name}"?`, type: "danger", confirmText: "Delete", cancelText: "Cancel" });
        if (!ok) return;
        try { await supportTicketService.deleteCategory(item.id); toastNotify.success("Deleted."); fetchItems(); }
        catch (err) { toastNotify.error(err.response?.data?.message || "Delete failed."); }
        finally { confirmModal.handleAlertClose(); }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (modal.cat ? !canEdit : !canCreate) return;
        setSaving(true);
        try {
            const isEdit = Boolean(modal.cat?.id);
            const payload = {
                name: form.name,
                description: form.description,
                color: form.color,
                icon: form.icon,
                ...(isEdit ? { status: form.status } : {}),
            };
            const res = isEdit
                ? await supportTicketService.updateCategory(modal.cat.id, payload)
                : await supportTicketService.createCategory(payload);
            toastNotify.success(res.data?.message || `Category ${isEdit ? "updated" : "created"}.`);
            closeModal(true);
        } catch (err) { toastNotify.error(err.response?.data?.message || "Save failed."); }
        finally { setSaving(false); }
    };

    const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold">Ticket Categories</h1>
                    <p className="text-sm text-slate-500">Organise tickets into categories for faster routing and reporting.</p>
                </div>
                {canCreate ? <Button onClick={openCreate} className="gap-2"><Plus size={16} />Add Category</Button> : null}
            </div>

            <DataTable
                columns={[
                    { label: "#",            width: "44px"  },
                    { label: "Category",     width: "220px" },
                    { label: "Description",  width: "280px" },
                    { label: "Tickets",      width: "80px",  className: "text-center" },

                    { label: "Status",       width: "100px" },
                    { label: "Actions",      width: "100px", className: "text-center" },
                ]}
                data={items} loading={loading}
                renderRow={(item, i) => (
                    <DataTableRow key={item.id}>
                        <DataTableCell className="text-slate-400">{i + 1}</DataTableCell>
                        <DataTableCell>
                            <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white text-xs" style={{ backgroundColor: item.color || "#6366f1" }}>
                                    <Tag size={13} />
                                </span>
                                <span className="font-medium text-slate-900 dark:text-white">{item.name}</span>
                            </div>
                        </DataTableCell>
                        <DataTableCell className="text-sm text-slate-500">{item.description || "—"}</DataTableCell>
                        <DataTableCell className="text-center font-semibold">{item.tickets_count ?? 0}</DataTableCell>

                        <DataTableCell>
                            {canEdit ? <button type="button" onClick={() => toggleStatus(item)} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${item.status === "active" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                                {item.status === "active" ? "Active" : "Inactive"}
                            </button> : <span>{item.status === "active" ? "Active" : "Inactive"}</span>}
                        </DataTableCell>
                        <DataTableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5">
                                {canEdit ? <TableEditButton title="Edit" onClick={() => openEdit(item)}>Edit</TableEditButton> : null}
                                {canDelete ? <CommonListDropdown button={<TableMoreButton title="More" />} position="bottom" width="w-[150px]"
                                    items={[{ iconComponent: <Trash2 size={15} />, label: "Delete", onClick: () => deleteItem(item), isRed: true }]}
                                /> : null}
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
                notFoundMessage="No categories yet. Add your first one."
            />

            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />

            {/* create / edit modal */}
            <Dialog open={modal.open} onOpenChange={(v) => { if (!v && !saving) closeModal(false); }}>
                <DialogContent className="max-w-md gap-0 p-0">
                    <DialogHeader className="border-b border-cGray100 px-6 py-4 dark:border-cDarkCharcoal">
                        <DialogTitle className="text-base font-semibold">{modal.cat ? "Edit Category" : "Add Category"}</DialogTitle>
                    </DialogHeader>
                    <form id="cat-form" onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
                        <div>
                            <label className={labelClass}>Name <span className="text-red-500">*</span></label>
                            <input required value={form.name} onChange={e => set("name", e.target.value)} placeholder="e.g. Delivery Issue" className={inputClass} />
                        </div>
                        <div>
                            <label className={labelClass}>Description</label>
                            <input value={form.description || ""} onChange={e => set("description", e.target.value)} placeholder="Optional description" className={inputClass} />
                        </div>
                        <div className={`grid gap-3 ${modal.cat ? "sm:grid-cols-2" : ""}`}>
                            <div>
                                <label className={labelClass}>Color</label>
                                <div className="flex items-center gap-2">
                                    <input type="color" value={form.color || "#3b82f6"} onChange={e => set("color", e.target.value)} className="h-10 w-10 cursor-pointer rounded-br8 border border-cGray200" />
                                    <input value={form.color || ""} onChange={e => set("color", e.target.value)} placeholder="#3b82f6" className={`${inputClass} font-mono`} />
                                </div>
                            </div>
                            {modal.cat ? (
                                <div>
                                    <label className={labelClass}>Status</label>
                                    <select value={form.status} onChange={e => set("status", e.target.value)} className={inputClass}>
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                    </select>
                                </div>
                            ) : null}
                        </div>
                    </form>
                    <DialogFooter className="border-t border-cGray100 px-6 py-4 dark:border-cDarkCharcoal">
                        <Button variant="outline" onClick={() => closeModal(false)} disabled={saving}>Cancel</Button>
                        {(modal.cat ? canEdit : canCreate) ? <Button type="submit" form="cat-form" disabled={saving} className="gap-2">
                            {saving ? <><Loader2 size={15} className="animate-spin" />Saving…</> : modal.cat ? "Save Changes" : "Add Category"}
                        </Button> : null}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
