import { CheckCircle2, Clock, Plus, RefreshCw, Trash2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import {
    Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@backend/components/ui/dialog";
import { Input } from "@backend/components/ui/input";
import { Label } from "@backend/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@backend/components/ui/tabs";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { channelMeta, conversationsService } from "../services/conversationsService";
import MetaTemplateModal from "./components/MetaTemplateModal";

const STATUS_BADGE = {
    approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
    pending: "border-amber-200 bg-amber-50 text-amber-700",
    rejected: "border-red-200 bg-red-50 text-red-700",
    local: "border-slate-200 bg-slate-100 text-slate-500",
};

function QuickReplyModal({ open, template, onClose }) {
    const [form, setForm] = useState({ name: "", body: "", shortcut: "" });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) setForm(template ? { name: template.name, body: template.body || "", shortcut: template.shortcut || "" } : { name: "", body: "", shortcut: "" });
    }, [open, template]);

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            if (template) {
                await conversationsService.templates.update(template.id, form);
            } else {
                await conversationsService.templates.create(form);
            }
            toastNotify.success(`Quick reply ${template ? "updated" : "created"}.`);
            onClose(true);
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Save failed.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose(false)}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>{template ? "Edit Quick Reply" : "New Quick Reply"}</DialogTitle></DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <div>
                        <Label>Name</Label>
                        <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
                    </div>
                    <div>
                        <Label>Shortcut <span className="text-xs text-slate-400">(e.g. /return)</span></Label>
                        <Input value={form.shortcut} onChange={(e) => setForm((f) => ({ ...f, shortcut: e.target.value }))} placeholder="/return" />
                    </div>
                    <div>
                        <Label>Message</Label>
                        <textarea
                            value={form.body}
                            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                            rows={4}
                            required
                            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cPrimary400 dark:border-slate-700 dark:bg-slate-900"
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onClose(false)}>Cancel</Button>
                        <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export default function ConversationsTemplates({ embedded = false }) {
    const confirmModal = useConfirmAlertModalHook();
    const [approved, setApproved] = useState([]);
    const [quickReplies, setQuickReplies] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [modal, setModal] = useState({ open: false, template: null });
    const [metaModalOpen, setMetaModalOpen] = useState(false);
    const [selectedAccountId, setSelectedAccountId] = useState("");

    const load = async () => {
        setLoading(true);
        try {
            const [approvedRes, quickRes, metaRes] = await Promise.all([
                conversationsService.templates.list({ is_quick_reply: 0 }),
                conversationsService.templates.list({ is_quick_reply: 1 }),
                conversationsService.meta(),
            ]);
            setApproved(approvedRes.data?.data || []);
            setQuickReplies(quickRes.data?.data || []);
            // Approved message templates are a WhatsApp concept — Messenger and
            // Instagram accounts cannot sync or submit them.
            const templateAccounts = (metaRes.data?.data?.accounts || [])
                .filter((item) => channelMeta(item.channel).supportsTemplates);
            setAccounts(templateAccounts);
            setSelectedAccountId((current) => current || templateAccounts.find((item) => item.is_default)?.id || templateAccounts[0]?.id || "");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []); // eslint-disable-line

    const syncFromMeta = async () => {
        const account = accounts.find((item) => String(item.id) === String(selectedAccountId));
        if (!account) {
            toastNotify.error("Add a WhatsApp account first — only WhatsApp supports message templates.");
            return;
        }
        setSyncing(true);
        try {
            const res = await conversationsService.accounts.syncTemplates(account.id);
            toastNotify.success(res.data?.message || "Templates synced.");
            load();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Sync failed.");
        } finally {
            setSyncing(false);
        }
    };

    const deleteQuickReply = async (template) => {
        const ok = await confirmModal.configAlertModal({ title: "Delete Quick Reply", message: `Delete "${template.name}"?`, type: "danger", confirmText: "Delete", cancelText: "Cancel" });
        if (!ok) return;
        try {
            await conversationsService.templates.destroy(template.id);
            toastNotify.success("Quick reply deleted.");
            load();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Delete failed.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const closeModal = (saved) => {
        setModal({ open: false, template: null });
        if (saved) load();
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    {embedded ? <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Templates & Quick Replies</h2> : <h1 className="text-2xl font-semibold">Templates</h1>}
                    <p className="text-sm text-slate-500">Approved WhatsApp templates and quick reply shortcuts. Quick replies work on every channel.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <select value={selectedAccountId} onChange={(event) => setSelectedAccountId(event.target.value)} disabled={!accounts.length} className="h-9 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60">
                        {accounts.length === 0
                            ? <option value="">No WhatsApp account</option>
                            : accounts.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                    <Button variant="outline" className="gap-2" disabled={syncing || !accounts.length} onClick={syncFromMeta}>
                        <RefreshCw size={15} className={syncing ? "animate-spin" : ""} />{syncing ? "Syncing…" : "Sync from Meta"}
                    </Button>
                    <Button variant="outline" className="gap-2" disabled={!accounts.length} onClick={() => setMetaModalOpen(true)}>
                        <Plus size={16} />Create Meta Template
                    </Button>
                    <Button className="gap-2" onClick={() => setModal({ open: true, template: null })}>
                        <Plus size={16} />New Quick Reply
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="approved">
                <TabsList>
                    <TabsTrigger value="approved">Meta Templates</TabsTrigger>
                    <TabsTrigger value="quick">Quick Replies</TabsTrigger>
                </TabsList>

                <TabsContent value="approved" className="mt-4">
                    {!loading && approved.length === 0 && (
                        <p className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">
                            No approved templates yet. Click "Sync from Meta" to pull your approved templates.
                        </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {approved.filter((template) => !selectedAccountId || String(template.account_id) === String(selectedAccountId)).map((t) => (
                            <div key={t.id} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-cDarkView">
                                <div className="flex items-center justify-between">
                                    <p className="font-medium text-slate-900 dark:text-white">{t.name}</p>
                                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[t.status] || STATUS_BADGE.local}`}>
                                        {t.status === "approved" ? <CheckCircle2 size={10} /> : t.status === "rejected" ? <XCircle size={10} /> : <Clock size={10} />}
                                        {t.status}
                                    </span>
                                </div>
                                <p className="mt-1 text-xs text-slate-400">{t.category} · {t.language}</p>
                                <p className="mt-2 line-clamp-3 text-sm text-slate-600 dark:text-slate-300">{t.body || "—"}</p>
                            </div>
                        ))}
                    </div>
                </TabsContent>

                <TabsContent value="quick" className="mt-4">
                    {!loading && quickReplies.length === 0 && (
                        <p className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">
                            No quick replies yet. Create shortcuts like "/return" to insert canned replies fast.
                        </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {quickReplies.map((t) => (
                            <div key={t.id} className="group relative rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-cDarkView">
                                <button type="button" onClick={() => deleteQuickReply(t)} className="absolute right-3 top-3 text-slate-300 opacity-0 hover:text-red-600 group-hover:opacity-100">
                                    <Trash2 size={14} />
                                </button>
                                <button type="button" onClick={() => setModal({ open: true, template: t })} className="text-left">
                                    <p className="font-mono text-xs font-semibold text-cPrimary600">{t.shortcut}</p>
                                    <p className="mt-1 font-medium text-slate-900 dark:text-white">{t.name}</p>
                                    <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{t.body}</p>
                                </button>
                            </div>
                        ))}
                    </div>
                </TabsContent>
            </Tabs>

            <QuickReplyModal open={modal.open} template={modal.template} onClose={closeModal} />
            <MetaTemplateModal open={metaModalOpen} accounts={accounts} selectedAccountId={selectedAccountId} onClose={(saved) => { setMetaModalOpen(false); if (saved) load(); }} />
            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
        </div>
    );
}
