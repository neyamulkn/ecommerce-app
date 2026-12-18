import { Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { DEFAULT_INBOX_APPEARANCE, normalizeInboxAppearance } from "@backend/components/inbox/inboxAppearance";
import InboxConversationThread from "@backend/components/inbox/InboxConversationThread";
import InboxReplyComposer from "@backend/components/inbox/InboxReplyComposer";
import { Button } from "@backend/components/ui/button";
import { clearInboxAppearanceCache } from "@backend/hooks/inbox/useInboxAppearance";
import useCan from "@backend/hooks/useCan";
import { inboxService } from "@backend/services/inboxService";
import { toastNotify } from "@backend/utils/toast";

const colorFields = [
    ["accent", "Accent"], ["panel", "Panel"], ["border", "Border"],
    ["incoming_background", "Customer bubble"], ["incoming_text", "Customer text"],
    ["outgoing_background", "Staff bubble"], ["outgoing_text", "Staff text"],
    ["internal_background", "Internal note"], ["internal_text", "Internal text"],
];

const displayFields = [
    ["avatar", "Avatars"], ["author", "Sender names"], ["timestamp", "Timestamps"],
    ["attachments", "Attachments"], ["attachment_previews", "Attachment previews"],
    ["day_dividers", "Day dividers"], ["delivery_status", "Delivery / seen status"],
    ["edited", "Edited label"], ["internal_label", "Internal note label"],
    ["message_actions", "Message actions"],
];

const previewMessages = [
    { id: 1, direction: "inbound", sender_name: "Customer", body: "Can you confirm availability for next week?", created_at: new Date().toISOString(), staff_seen_by: [{ id: 1, name: "Support Team" }], attachments: [] },
    { id: 2, direction: "outbound", sender_type: "staff", sender_id: 1, sender_name: "Admin", body: "Yes, it is available. I will send the details now.", created_at: new Date().toISOString(), status: "delivered", is_own: true, attachments: [] },
];

export default function InboxAppearanceSettings() {
    const canManage = useCan()("settings-edit");
    const [form, setForm] = useState(DEFAULT_INBOX_APPEARANCE);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const preview = useMemo(() => normalizeInboxAppearance(form), [form]);

    useEffect(() => {
        let active = true;
        inboxService.appearance().then(({ data }) => {
            if (active) setForm(data?.data || DEFAULT_INBOX_APPEARANCE);
        }).catch((error) => toastNotify.error(error.response?.data?.message || "Inbox appearance could not be loaded."))
            .finally(() => active && setLoading(false));
        return () => { active = false; };
    }, []);

    const save = async () => {
        setSaving(true);
        try {
            const { data } = await inboxService.updateAppearance(form);
            setForm(data?.data || form);
            clearInboxAppearanceCache();
            toastNotify.success(data?.message || "Inbox appearance updated successfully.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Inbox appearance could not be saved.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading Inbox appearance...</div>;

    return (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
            <div className="space-y-6">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-slate-950">Inbox appearance</h2>
                    <p className="mt-1 text-sm leading-6 text-slate-500">These defaults apply to Core Inbox and every module that uses the shared conversation components. Developers can still override them per page, modal, or drawer.</p>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        {colorFields.map(([key, label]) => <label key={key} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"><span className="text-xs font-semibold text-slate-600">{label}</span><input type="color" value={form.colors[key]} disabled={!canManage} onChange={(event) => setForm((current) => ({ ...current, colors: { ...current.colors, [key]: event.target.value } }))} className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent p-0" /></label>)}
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <SelectField label="Density" value={form.density} disabled={!canManage} options={["comfortable", "compact"]} onChange={(value) => setForm((current) => ({ ...current, density: value }))} />
                        <SelectField label="Bubble radius" value={form.bubble_radius} disabled={!canManage} options={["small", "medium", "large"]} onChange={(value) => setForm((current) => ({ ...current, bubble_radius: value }))} />
                    </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="font-semibold text-slate-950">Default message details</h3>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {displayFields.map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-600"><input type="checkbox" checked={Boolean(form.display[key])} disabled={!canManage} onChange={(event) => setForm((current) => ({ ...current, display: { ...current.display, [key]: event.target.checked } }))} />{label}</label>)}
                    </div>
                    {canManage ? <Button type="button" onClick={save} disabled={saving} className="mt-5"><Save size={15} />{saving ? "Saving..." : "Save Inbox appearance"}</Button> : null}
                </section>
            </div>

            <section className="min-h-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm">
                <div className="border-b border-slate-200 bg-white px-5 py-3"><h3 className="font-semibold text-slate-950">Live preview</h3><p className="text-xs text-slate-500">Same thread and composer used by pages, drawers, and modals.</p></div>
                <div className="p-5"><InboxConversationThread appearance={preview.thread} currentUserId={1} display={preview.display} messages={previewMessages} /></div>
                <div className="border-t border-slate-200 bg-white"><InboxReplyComposer appearance={preview.composer} capabilities={{ attachments: true, internalNotes: true }} display={{ dragDrop: false }} files={[]} message="" onFilesChange={() => {}} onInternalChange={() => {}} onMessageChange={() => {}} onSubmit={(event) => event.preventDefault()} /></div>
            </section>
        </div>
    );
}

function SelectField({ disabled, label, onChange, options, value }) {
    return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span><select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm capitalize outline-none focus:border-cPrimary500">{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
}
