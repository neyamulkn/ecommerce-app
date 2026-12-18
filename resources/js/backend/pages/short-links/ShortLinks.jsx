import { Copy, ExternalLink, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DateTimeInput from "@backend/components/input/DateTimeInput";
import { ToggleButton } from "@backend/components/input/toggle";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { shortLinkService } from "@backend/services/shortLinkService";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { copyTextToClipboard } from "@backend/utils/clipboard";
import { toastNotify } from "@backend/utils/toast";

const emptyMeta = { current_page: 1, last_page: 1, per_page: 20, total: 0 };
const emptyForm = { title: "", destination_url: "", expires_at: "" };
const defaultFilters = { search: "" };

export default function ShortLinks() {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState(emptyMeta);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState({ ...defaultFilters });
    const [appliedFilters, setAppliedFilters] = useState({ ...defaultFilters });
    const [loading, setLoading] = useState(true);
    const [workingId, setWorkingId] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [created, setCreated] = useState(null);
    const [saving, setSaving] = useState(false);
    const selection = useBulkSelection(items);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await shortLinkService.list({ page, per_page: 20, search: appliedFilters.search || undefined });
            const payload = response.data?.data || {};
            setItems(payload.items || []);
            setMeta(payload.meta || emptyMeta);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load short links.");
        } finally {
            setLoading(false);
        }
    }, [appliedFilters.search, page]);

    useEffect(() => {
        load();
    }, [load]);

    const applyFilters = (nextFilters) => {
        setPage(1);
        setAppliedFilters(nextFilters);
    };

    const resetFilters = () => {
        setFilters({ ...defaultFilters });
        setPage(1);
        setAppliedFilters({ ...defaultFilters });
    };

    const openCreate = () => {
        setForm(emptyForm);
        setCreated(null);
        setModalOpen(true);
    };

    const create = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const response = await shortLinkService.create({
                ...form,
                title: form.title.trim() || null,
                expires_at: form.expires_at || null,
            });
            setCreated(response.data?.data || null);
            toastNotify.success("Short link created.");
            await load();
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message ||
                Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
                "Unable to create short link."
            );
        } finally {
            setSaving(false);
        }
    };

    const setActive = async (item, active) => {
        setWorkingId(item.id);
        try {
            await shortLinkService.setActive(item.id, active);
            toastNotify.success(active ? "Short link enabled." : "Short link disabled.");
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update short link.");
        } finally {
            setWorkingId(null);
        }
    };

    const remove = async (item) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete short link",
            message: `Delete ${item.title || item.short_url}? The short URL will stop working immediately.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        setWorkingId(item.id);
        try {
            await shortLinkService.remove(item.id);
            toastNotify.success("Short link deleted.");
            if (items.length === 1 && page > 1) setPage(page - 1);
            else await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete short link.");
        } finally {
            setWorkingId(null);
            confirmModal.handleAlertClose();
        }
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await shortLinkService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.data?.message || `${selectedIds.length} short links updated.`);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk short-link action failed.");
            throw error;
        }
    };

    const bulkActions = [
        can("short-links-edit") ? {
            key: "change_status",
            label: "Change status",
            icon: RefreshCw,
            fields: [{ name: "is_active", label: "Status", type: "select", required: true, options: [{ value: 1, label: "Enabled" }, { value: 0, label: "Disabled" }] }],
            confirm: (count) => `Choose the availability of ${count} selected short links.`,
            confirmLabel: "Update links",
            handler: runBulkAction,
        } : null,
        can("short-links-delete") ? { key: "delete", label: "Delete", icon: Trash2, variant: "danger", dialogTitle: "Delete selected short links?", confirm: (count) => `Delete ${count} selected short links? Their URLs will stop working immediately.`, confirmLabel: "Delete links", handler: runBulkAction } : null,
    ].filter(Boolean);

    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <header className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div className="flex items-center gap-2">
                        <Link2 className="size-5 text-violet-600" />
                        <h1 className="text-xl font-semibold text-slate-950">Short Links</h1>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                        Create compact links for social posts, chats, and other manual sharing.
                    </p>
                </div>
                {can("short-links-create") ? (
                    <Button onClick={openCreate}><Plus />Create short link</Button>
                ) : null}
            </header>

            <div className="relative z-20"><DataTableFilters
                variant="dropdown"
                title="Short Link List"
                fields={[{ name: "search", type: "search", placeholder: "Search links...", showInToolbar: true }]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={applyFilters}
                onReset={resetFilters}
                debounceMs={400}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="short link" entityNamePlural="short links" floating /></div>
            <section className="data-table-shell overflow-hidden rounded-b-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                                <th className="w-11 px-3 py-3 text-center"><Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} disabled={loading || items.length === 0} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all short links on this page" title="Select all short links on this page" /></th>
                                {['Link', 'Destination', 'Clicks', 'Created', 'Status', 'Actions'].map((heading) => (
                                    <th key={heading} className="px-4 py-3">{heading}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {!loading && items.map((item) => (
                                <tr key={item.id} className="hover:bg-slate-50/60">
                                    <td className="w-11 px-3 py-3 text-center"><Checkbox checked={selection.isSelected(item.id)} disabled={workingId === item.id} onCheckedChange={(checked) => selection.toggleOne(item.id, checked === true)} aria-label="Select short link" title="Select short link" /></td>
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-slate-900">{item.title || "Untitled link"}</p>
                                        <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-violet-600 hover:text-violet-700" onClick={() => copyTextToClipboard({ text: item.short_url, successMessage: "Short link copied." })}>
                                            {item.short_url}<Copy className="size-3" />
                                        </button>
                                    </td>
                                    <td className="max-w-sm px-4 py-3">
                                        <a href={item.destination_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 truncate text-slate-600 hover:text-violet-600" title={item.destination_url}>
                                            <span className="truncate">{item.destination_url}</span><ExternalLink className="size-3 shrink-0" />
                                        </a>
                                        {item.expires_at ? <p className="mt-1 text-xs text-slate-400">Expires {formatDateTime(item.expires_at)}</p> : null}
                                    </td>
                                    <td className="px-4 py-3 font-semibold tabular-nums">{Number(item.click_count || 0).toLocaleString()}</td>
                                    <td className="px-4 py-3 text-slate-500">{formatDateTime(item.created_at)}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            {can("short-links-edit") ? <ToggleButton tooltip={false} size="sm" isActive={item.is_active} onClick={(active) => setActive(item, active)} /> : null}
                                            <span className={item.is_active ? "text-xs font-medium text-emerald-600" : "text-xs font-medium text-slate-400"}>{item.is_active ? "Active" : "Disabled"}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1">
                                            <Button size="icon" variant="ghost" title="Copy short link" onClick={() => copyTextToClipboard({ text: item.short_url, successMessage: "Short link copied." })}><Copy /></Button>
                                            {can("short-links-delete") ? <Button size="icon" variant="ghost" title="Delete short link" disabled={workingId === item.id} onClick={() => remove(item)}><Trash2 className="text-rose-600" /></Button> : null}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {loading ? <tr><td colSpan="7" className="p-10 text-center text-slate-500">Loading short links...</td></tr> : null}
                            {!loading && !items.length ? <tr><td colSpan="7" className="p-10 text-center text-slate-500">No manual short links found.</td></tr> : null}
                        </tbody>
                    </table>
                </div>

                <DataTablePagination type="paginate" meta={meta} page={page} setPage={setPage} loading={loading} perPage={20} />
            </section>

            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="w-[min(620px,calc(100vw-2rem))]">
                    <DialogHeader><DialogTitle>Create short link</DialogTitle></DialogHeader>
                    {created ? (
                        <div className="space-y-4">
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                                <p className="text-sm font-semibold text-emerald-900">Your short link is ready</p>
                                <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-white p-2">
                                    <input readOnly value={created.short_url} className="min-w-0 flex-1 bg-transparent px-2 text-sm font-medium text-slate-800 outline-none" />
                                    <Button type="button" onClick={() => copyTextToClipboard({ text: created.short_url, successMessage: "Short link copied." })}><Copy />Copy</Button>
                                </div>
                            </div>
                            <DialogFooter><Button variant="outline" onClick={() => setModalOpen(false)}>Done</Button><Button onClick={openCreate}>Create another</Button></DialogFooter>
                        </div>
                    ) : (
                        <form className="space-y-4" onSubmit={create}>
                            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                                <span>Destination URL *</span>
                                <input autoFocus required type="url" maxLength={4000} value={form.destination_url} onChange={(event) => setForm({ ...form, destination_url: event.target.value })} placeholder="https://example.com/offer" className="h-11 rounded-lg border border-slate-200 px-3 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
                            </label>
                            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                                <span>Link name <span className="font-normal text-slate-400">(optional)</span></span>
                                <input maxLength={150} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Summer offer" className="h-11 rounded-lg border border-slate-200 px-3 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
                            </label>
                            <DateTimeInput label="Expiry date and time (optional)" name="expires_at" value={form.expires_at} onChange={(value) => setForm({ ...form, expires_at: value })} min={new Date().toISOString()} />
                            <DialogFooter><Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Creating..." : "Create short link"}</Button></DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
        </div>
    );
}
