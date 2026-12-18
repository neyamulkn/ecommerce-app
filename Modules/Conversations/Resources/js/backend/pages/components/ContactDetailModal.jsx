import { Link2, Sparkles, Unlink } from "lucide-react";
import { useEffect, useState } from "react";

import {
    Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@backend/components/ui/dialog";
import { Button } from "@backend/components/ui/button";
import { Input } from "@backend/components/ui/input";
import { Label } from "@backend/components/ui/label";
import TagsInput from "@backend/components/input/TagsInput";
import { toastNotify } from "@backend/utils/toast";

import { conversationsService } from "../../services/conversationsService";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

export default function ContactDetailModal({ open, contactId, onClose, canEdit = false }) {
    const [contact, setContact] = useState(null);
    const [labels, setLabels] = useState([]);
    const [crmEnabled, setCrmEnabled] = useState(false);
    const [notes, setNotes] = useState("");
    const [leadSearch, setLeadSearch] = useState("");
    const [leadResults, setLeadResults] = useState([]);
    const [customerSearch, setCustomerSearch] = useState("");
    const [customerResults, setCustomerResults] = useState([]);
    const [history, setHistory] = useState([]);
    const [savingNotes, setSavingNotes] = useState(false);

    const load = async () => {
        if (!contactId) return;
        const [contactRes, metaRes, historyRes] = await Promise.all([
            conversationsService.contacts.show(contactId),
            conversationsService.meta(),
            conversationsService.contacts.history(contactId),
        ]);
        const data = contactRes.data?.data || {};
        setContact(data);
        setNotes(data.notes || "");
        setLabels(metaRes.data?.data?.labels || []);
        setCrmEnabled(!!metaRes.data?.data?.crm_enabled);
        setHistory(historyRes.data?.data?.items || []);
    };

    useEffect(() => { if (open) load(); }, [open, contactId]); // eslint-disable-line

    if (!contact) {
        return (
            <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
                <DialogContent className="sm:max-w-lg"><p className="py-8 text-center text-sm text-slate-400">Loading…</p></DialogContent>
            </Dialog>
        );
    }

    const updateLabels = async (nextLabels) => {
        if (!canEdit) return;
        setContact((c) => ({ ...c, labels: nextLabels }));
        try {
            await conversationsService.contacts.update(contact.id, { labels: nextLabels });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to update labels.");
        }
    };

    const saveNotes = async () => {
        if (!canEdit) return;
        setSavingNotes(true);
        try {
            await conversationsService.contacts.update(contact.id, { notes });
            toastNotify.success("Notes saved.");
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to save notes.");
        } finally {
            setSavingNotes(false);
        }
    };

    const convertToLead = async () => {
        if (!canEdit) return;
        try {
            const res = await conversationsService.contacts.convertToLead(contact.id);
            toastNotify.success("CRM lead created.");
            setContact((c) => ({ ...c, crm_lead: res.data?.data }));
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to create lead.");
        }
    };

    const searchLeads = async () => {
        if (leadSearch.trim().length < 2) return;
        try { const res = await conversationsService.contacts.searchLeads(leadSearch.trim()); setLeadResults(res.data?.data || []); }
        catch (err) { toastNotify.error(err.response?.data?.message || "Lead search failed."); }
    };

    const linkLead = async (lead) => {
        if (!canEdit) return;
        try {
            const res = await conversationsService.contacts.linkLead(contact.id, lead.id);
            toastNotify.success("Linked to CRM lead.");
            setContact((c) => ({ ...c, crm_lead: res.data?.data }));
            setLeadSearch("");
            setLeadResults([]);
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to link lead.");
        }
    };

    const searchCustomers = async () => {
        if (customerSearch.trim().length < 2) return;
        try { const res = await conversationsService.contacts.searchCustomers(customerSearch.trim()); setCustomerResults(res.data?.data || []); }
        catch (err) { toastNotify.error(err.response?.data?.message || "Customer search failed."); }
    };

    const linkCustomer = async (customer) => {
        if (!canEdit) return;
        try { const res = await conversationsService.contacts.linkCustomer(contact.id, customer?.id || null); setContact((current) => ({ ...current, linked_user: res.data?.data?.linked_user || null })); setCustomerResults([]); setCustomerSearch(""); toastNotify.success(customer ? "Customer linked." : "Customer unlinked."); }
        catch (err) { toastNotify.error(err.response?.data?.message || "Customer link failed."); }
    };

    const unlinkLead = async () => {
        if (!canEdit) return;
        try {
            await conversationsService.contacts.unlinkLead(contact.id);
            toastNotify.success("Unlinked from CRM lead.");
            setContact((c) => ({ ...c, crm_lead: null }));
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to unlink.");
        }
    };

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{contact.display_name || contact.name || contact.phone}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                    <p className="font-mono text-xs text-slate-400">{contact.phone}</p>

                    <div className="grid gap-3 rounded-lg border border-slate-200 p-3 text-sm sm:grid-cols-3"><div><p className="text-xs text-slate-400">Channel Account</p><p className="font-medium">{contact.account?.label || "—"}</p></div><div><p className="text-xs text-slate-400">Conversations</p><p className="font-medium">{contact.conversations?.length || 0}</p></div><div><p className="text-xs text-slate-400">Last Message</p><p className="font-medium">{contact.last_message_at ? formatDateTime(contact.last_message_at) : "—"}</p></div></div>

                    <div className="rounded-lg border border-slate-200 p-3"><p className="mb-2 text-sm font-semibold">Linked Customer</p>{contact.linked_user ? <div className="flex items-center justify-between text-sm"><span>{contact.linked_user.name} · {contact.linked_user.email}</span>{canEdit ? <Button size="sm" variant="outline" onClick={() => linkCustomer(null)}>Unlink</Button> : null}</div> : canEdit ? <><div className="flex gap-2"><Input value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search customer name, email or phone" /><Button size="sm" variant="outline" onClick={searchCustomers}>Find</Button></div>{customerResults.map((customer) => <button key={customer.id} type="button" onClick={() => linkCustomer(customer)} className="mt-1 block w-full rounded bg-slate-50 p-2 text-left text-xs"><strong>{customer.name}</strong> · {customer.email || customer.phone}</button>)}</> : <p className="text-sm text-slate-400">No customer linked.</p>}</div>

                    <div>
                        <Label className="mb-1.5 block">Labels</Label>
                        <TagsInput
                            canEdit={canEdit}
                            allowCreate={false}
                            options={labels}
                            value={contact.labels || []}
                            onChange={updateLabels}
                            valueKey="key"
                            colorKey="color"
                            labelKey="name"
                            outputFormat="value"
                            emptyText="No labels"
                        />
                    </div>

                    <div>
                        <Label className="mb-1.5 block">Notes</Label>
                        <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            readOnly={!canEdit}
                            rows={3}
                            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cPrimary400 dark:border-slate-700 dark:bg-slate-900"
                        />
                        {canEdit ? <Button size="sm" variant="outline" className="mt-1.5" disabled={savingNotes} onClick={saveNotes}>
                            {savingNotes ? "Saving…" : "Save Notes"}
                        </Button> : null}
                    </div>

                    {crmEnabled && (
                        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                            <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">CRM</p>
                            {contact.crm_lead ? (
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{contact.crm_lead.name}</p>
                                        <p className="text-xs text-slate-400">{contact.crm_lead.lead_code} · {contact.crm_lead.status}</p>
                                    </div>
                                    {canEdit ? <Button size="sm" variant="outline" className="gap-1" onClick={unlinkLead}>
                                        <Unlink size={13} />Unlink
                                    </Button> : null}
                                    <Button size="sm" variant="outline" onClick={() => window.open(`/admin/crm/leads/${contact.crm_lead.id}`, "_blank")}>View</Button>
                                </div>
                            ) : canEdit ? (
                                <div className="space-y-2">
                                    <Button size="sm" className="w-full gap-2" onClick={convertToLead}>
                                        <Sparkles size={14} />Convert to CRM Lead
                                    </Button>
                                    <div className="flex gap-2">
                                        <Input value={leadSearch} onChange={(e) => setLeadSearch(e.target.value)} placeholder="Search lead name, phone or code" className="h-9" />
                                        <Button size="sm" variant="outline" className="gap-1" onClick={searchLeads}>
                                            <Link2 size={13} />Find
                                        </Button>
                                    </div>
                                    {leadResults.map((lead) => <button key={lead.id} type="button" onClick={() => linkLead(lead)} className="block w-full rounded bg-slate-50 p-2 text-left text-xs"><strong>{lead.name}</strong> · {lead.lead_code} · {lead.phone}</button>)}
                                </div>
                            ) : <p className="text-sm text-slate-400">No CRM lead linked.</p>}
                        </div>
                    )}

                    <div><p className="mb-2 text-sm font-semibold">Conversation History</p><div className="space-y-2">{(contact.conversations || []).map((conversation) => <button key={conversation.id} type="button" onClick={() => window.location.assign(`/admin/conversations/inbox/${conversation.id}`)} className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-2 text-left text-xs"><span><strong className="capitalize">{conversation.status}</strong> · {conversation.assignee?.name || "Unassigned"} · {conversation.messages_count} messages</span><span>{conversation.last_message_at ? formatDateTime(conversation.last_message_at) : "—"}</span></button>)}</div></div>
                    <div><p className="mb-2 text-sm font-semibold">Recent Messages</p><div className="max-h-56 space-y-2 overflow-y-auto">{history.map((message) => <div key={message.id} className={`rounded-lg p-2 text-xs ${message.direction === "outbound" ? "ml-8 bg-emerald-50" : "mr-8 bg-slate-100"}`}><p>{message.body || message.type}</p><p className="mt-1 text-[10px] text-slate-400">{message.direction} · {message.status} · {formatDateTime(message.created_at)}</p></div>)}</div></div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
