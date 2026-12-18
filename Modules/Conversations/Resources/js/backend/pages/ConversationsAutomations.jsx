import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Clock3, Edit3, LoaderCircle, MessageSquareText, Plus, Power, Save, Trash2, UserPlus, Workflow } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { Input } from "@backend/components/ui/input";
import { toastNotify } from "@backend/utils/toast";

import { CHANNELS, conversationsService, labelize } from "../services/conversationsService";

const EMPTY_FORM = {
    name: "", trigger: "incoming_message", keyword: "", channel: "", account_id: "", assign_team_id: "",
    assign_staff_id: "", staff_strategy: "least_busy", label: "", conversation_priority: "", auto_reply: "", create_lead: false,
    cooldown_minutes: 60, once_per_conversation: false, delay_value: 10,
    notify_staff: false, notify_manager: false, reassign: false, conversation_status: "",
    stop_after_match: true, priority: 100, is_active: true,
};

export default function ConversationsAutomations() {
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ accounts: [], teams: [], staff: [], crm_enabled: false });
    const [form, setForm] = useState(EMPTY_FORM);
    const [editingId, setEditingId] = useState(null);
    const [modalOpen, setModalOpen] = useState(false);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const load = () => Promise.all([conversationsService.automations.list(), conversationsService.meta()])
        .then(([rulesResponse, metaResponse]) => {
            const rules = rulesResponse.data?.data?.items;
            setItems(Array.isArray(rules) ? rules : []);
            setMeta(metaResponse.data?.data || { accounts: [], teams: [], staff: [], crm_enabled: false });
        })
        .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load automations."))
        .finally(() => setLoading(false));

    useEffect(() => { load(); }, []);

    const hasAction = useMemo(() => Boolean(
        form.assign_team_id || form.assign_staff_id || form.label || form.conversation_priority
        || form.auto_reply.trim() || form.create_lead || form.notify_staff || form.notify_manager
        || form.reassign || form.conversation_status
    ), [form]);

    const setValue = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    const availableStaff = useMemo(() => {
        if (!form.assign_team_id) return meta.staff || [];
        const team = (meta.teams || []).find((item) => String(item.id) === String(form.assign_team_id));
        return team?.members || [];
    }, [form.assign_team_id, meta.staff, meta.teams]);

    const selectTeam = (teamId) => setForm((current) => {
        const team = (meta.teams || []).find((item) => String(item.id) === String(teamId));
        const staffStillBelongs = !current.assign_staff_id || (team?.members || []).some((member) => String(member.id) === String(current.assign_staff_id));
        return { ...current, assign_team_id: teamId, assign_staff_id: staffStillBelongs ? current.assign_staff_id : "" };
    });

    const reset = () => {
        setForm(EMPTY_FORM);
        setEditingId(null);
        setShowAdvanced(false);
        setModalOpen(false);
    };

    const openCreate = (preset = {}) => {
        setEditingId(null);
        setShowAdvanced(false);
        setForm({ ...EMPTY_FORM, ...preset });
        setModalOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        if (!hasAction) return toastNotify.error("Select at least one automation action.");

        const payload = {
            name: form.name.trim() || suggestedName(form),
            trigger: form.trigger,
            conditions: {
                keyword: form.trigger === "keyword_match" ? form.keyword : null,
                channel: form.channel || null,
                account_id: numberOrNull(form.account_id),
                cooldown_minutes: inboundTrigger(form.trigger) ? Number(form.cooldown_minutes || 0) : null,
                once_per_conversation: inboundTrigger(form.trigger) ? Boolean(form.once_per_conversation) : null,
                minutes: form.trigger === "staff_response_overdue" ? Number(form.delay_value) : null,
                days: form.trigger === "conversation_inactive" ? Number(form.delay_value) : null,
            },
            actions: {
                assign_team_id: numberOrNull(form.assign_team_id),
                assign_staff_id: numberOrNull(form.assign_staff_id),
                staff_strategy: form.assign_team_id && !form.assign_staff_id ? form.staff_strategy : null,
                label: form.label || null,
                priority: form.conversation_priority || null,
                auto_reply: inboundTrigger(form.trigger) ? (form.auto_reply || null) : null,
                create_lead: Boolean(form.create_lead),
                notify_staff: Boolean(form.notify_staff),
                notify_manager: Boolean(form.notify_manager),
                reassign: Boolean(form.reassign),
                conversation_status: form.conversation_status || null,
                stop_after_match: Boolean(form.stop_after_match),
            },
            priority: Number(form.priority),
            is_active: Boolean(form.is_active),
        };

        setSaving(true);
        try {
            const response = editingId
                ? await conversationsService.automations.update(editingId, payload)
                : await conversationsService.automations.create(payload);
            toastNotify.success(response.data?.message || "Automation saved.");
            reset();
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save automation.");
        } finally {
            setSaving(false);
        }
    };

    const edit = (item) => {
        setEditingId(item.id);
        setForm({
            name: item.name, trigger: item.trigger, keyword: item.conditions?.keyword || "",
            channel: item.conditions?.channel || "",
            account_id: item.conditions?.account_id || "", assign_team_id: item.actions?.assign_team_id || "",
            assign_staff_id: item.actions?.assign_staff_id || "", label: item.actions?.label || "",
            staff_strategy: item.actions?.staff_strategy || "team_queue",
            cooldown_minutes: item.conditions?.cooldown_minutes ?? 0,
            once_per_conversation: Boolean(item.conditions?.once_per_conversation),
            delay_value: item.conditions?.minutes || item.conditions?.days || 10,
            notify_staff: Boolean(item.actions?.notify_staff), notify_manager: Boolean(item.actions?.notify_manager),
            reassign: Boolean(item.actions?.reassign), conversation_status: item.actions?.conversation_status || "",
            conversation_priority: item.actions?.priority || "", auto_reply: item.actions?.auto_reply || "",
            create_lead: Boolean(item.actions?.create_lead), stop_after_match: item.actions?.stop_after_match !== false,
            priority: item.priority, is_active: Boolean(item.is_active),
        });
        setShowAdvanced(true);
        setModalOpen(true);
    };

    const toggle = async (item) => {
        const response = await conversationsService.automations.toggle(item.id);
        toastNotify.success(response.data?.message || "Automation updated.");
        await load();
    };

    const destroy = async (item) => {
        if (!window.confirm(`Delete automation “${item.name}”?`)) return;
        const response = await conversationsService.automations.destroy(item.id);
        toastNotify.success(response.data?.message || "Automation deleted.");
        await load();
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-white"><Workflow />Conversation Automations</h1>
                    <p className="mt-1 text-sm text-slate-500">Route, classify, reply, and create CRM leads from real inbound events.</p>
                </div>
                <Button type="button" className="gap-2" onClick={() => openCreate()}><Plus size={16} />Create automation</Button>
            </div>

            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Preset icon={MessageSquareText} title="Welcome reply" description="Reply once during business hours." onClick={() => openCreate({ trigger: "inside_business_hours", once_per_conversation: true, cooldown_minutes: 0, auto_reply: "Welcome! Thanks for contacting us. A team member will assist you shortly." })} />
                <Preset icon={MessageSquareText} title="Keyword routing" description="Match a word, route it, and reply." onClick={() => openCreate({ trigger: "keyword_match" })} />
                <Preset icon={Clock3} title="After-hours reply" description="Reply automatically outside business hours." onClick={() => openCreate({ trigger: "outside_business_hours", auto_reply: "Thanks for contacting us. We are currently closed and will reply during business hours." })} />
                <Preset icon={UserPlus} title="New lead workflow" description="Assign new chats and create a CRM lead." onClick={() => openCreate({ trigger: "new_conversation", create_lead: Boolean(meta.crm_enabled) })} />
            </section>

            <Dialog open={modalOpen} onOpenChange={(value) => { if (!value && !saving) reset(); }}>
                <DialogContent className="flex max-h-[92vh] w-[min(760px,calc(100vw-2rem))] max-w-[760px] flex-col gap-0 overflow-hidden p-0">
                    <DialogHeader className="border-b border-slate-200 px-6 py-5 dark:border-slate-700">
                        <DialogTitle>{editingId ? "Edit automation" : "Create automation"}</DialogTitle>
                        <DialogDescription>Choose when it runs and what the bot should do. Everything else is optional.</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
                        <div className="space-y-5 overflow-y-auto px-6 py-5">
                            <section className="space-y-3">
                                <StepTitle number="1" title="When should this run?" />
                                <div className="grid gap-4 md:grid-cols-2">
                                    <Select label="Trigger" value={form.trigger} onChange={(value) => setValue("trigger", value)} options={[
                                        ["incoming_message", "Every incoming message"], ["new_conversation", "Only for a new conversation"],
                                        ["keyword_match", "When message contains a keyword"], ["inside_business_hours", "During business hours"],
                                        ["outside_business_hours", "Outside business hours"], ["staff_response_overdue", "Staff has not replied"],
                                        ["conversation_inactive", "Conversation has no activity"],
                                    ]} empty={null} />
                                    {form.trigger === "keyword_match" && <Field label="Message contains"><Input autoFocus required value={form.keyword} onChange={(e) => setValue("keyword", e.target.value)} placeholder="e.g. Order status" /></Field>}
                                    {form.trigger === "staff_response_overdue" && <Field label="Wait before escalation" hint="Minutes after the latest customer message."><Input type="number" min="1" max="10080" required value={form.delay_value} onChange={(e) => setValue("delay_value", Number(e.target.value))} /></Field>}
                                    {form.trigger === "conversation_inactive" && <Field label="Inactive for" hint="Number of days without any message."><Input type="number" min="1" max="365" required value={form.delay_value} onChange={(e) => setValue("delay_value", Number(e.target.value))} /></Field>}
                                </div>
                                {inboundTrigger(form.trigger) && <div className="grid items-center gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60 md:grid-cols-2"><Field label="Auto-reply cooldown" hint="Prevents repeated replies."><select value={form.cooldown_minutes} onChange={(e) => setValue("cooldown_minutes", Number(e.target.value))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="0">No cooldown</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="360">6 hours</option><option value="720">12 hours</option><option value="1440">24 hours</option></select></Field><Check label="Only once per conversation" checked={form.once_per_conversation} onChange={(value) => setValue("once_per_conversation", value)} /></div>}
                            </section>

                            <section className="space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
                                <StepTitle number="2" title="What should happen?" />
                                <div className="grid gap-4 md:grid-cols-2">
                                    <Select label="Route to team" value={form.assign_team_id} onChange={selectTeam} options={(meta.teams || []).map((item) => [item.id, item.name])} empty="Do not change team" />
                                    <Select label="Assign specific staff (optional)" value={form.assign_staff_id} onChange={(value) => setValue("assign_staff_id", value)} options={availableStaff.map((item) => [item.id, item.name])} empty={form.assign_team_id ? "Choose automatically" : "Do not change staff"} />
                                </div>
                                {form.assign_team_id && !form.assign_staff_id && <div className="rounded-lg border border-cPrimary100 bg-cPrimary50/50 p-3 dark:border-cPrimary900 dark:bg-cPrimary900/10">
                                    <Select label="Then assign staff" value={form.staff_strategy} onChange={(value) => setValue("staff_strategy", value)} options={[["least_busy", "Least busy (recommended)"], ["round_robin", "Share equally (round robin)"], ["team_queue", "Leave in team queue for manual claim"]]} empty={null} />
                                    <p className="mt-1 text-xs text-slate-500">Unavailable and on-leave staff are skipped automatically. If nobody is available, the chat safely stays in the team queue.</p>
                                </div>}
                                {inboundTrigger(form.trigger) && <Field label="Send automatic reply (optional)"><textarea rows="3" value={form.auto_reply} onChange={(e) => setValue("auto_reply", e.target.value)} placeholder="Type the reply customers will receive…" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /></Field>}
                                {form.trigger === "staff_response_overdue" && <div className="flex flex-wrap gap-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><Check label="Remind assigned staff" checked={form.notify_staff} onChange={(value) => setValue("notify_staff", value)} /><Check label="Notify team manager" checked={form.notify_manager} onChange={(value) => setValue("notify_manager", value)} /><Check label="Reassign to another staff" checked={form.reassign} onChange={(value) => setValue("reassign", value)} /></div>}
                                {form.trigger === "conversation_inactive" && <Select label="Change conversation status" value={form.conversation_status} onChange={(value) => setValue("conversation_status", value)} options={[["closed", "Closed"], ["resolved", "Resolved"]]} empty="Choose status" />}
                                {!hasAction && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700">Select a team/staff member, add a reply, or choose an advanced action.</p>}
                            </section>

                            <section className="border-t border-slate-100 pt-4 dark:border-slate-800">
                                <button type="button" onClick={() => setShowAdvanced((value) => !value)} className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    Advanced options <ChevronDown size={16} className={`transition-transform ${showAdvanced ? "rotate-180" : ""}`} />
                                </button>
                                {showAdvanced && <div className="mt-4 space-y-4 rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60">
                                    <div className="grid gap-4 md:grid-cols-2">
                                        <Field label="Automation name" hint="Leave blank to generate it automatically."><Input value={form.name} onChange={(e) => setValue("name", e.target.value)} placeholder={suggestedName(form)} /></Field>
                                        <Select label="channel" value={form.channel} onChange={(value) => setValue("channel", value)} options={CHANNELS.map((item) => [item.value, item.label])} empty="All channels" />
                                        <Select label="channel account" value={form.account_id} onChange={(value) => setValue("account_id", value)} options={(meta.accounts || []).filter((item) => !form.channel || item.channel === form.channel).map((item) => [item.id, item.label])} empty="All accounts" />
                                        <Field label="Add label"><Input value={form.label} onChange={(e) => setValue("label", e.target.value)} placeholder="e.g. Order Inquiry" /></Field>
                                        <Select label="Set priority" value={form.conversation_priority} onChange={(value) => setValue("conversation_priority", value)} options={[["low", "Low"], ["normal", "Normal"], ["high", "High"], ["urgent", "Urgent"]]} />
                                        <Field label="Rule order" hint="Lower numbers run first."><Input type="number" min="1" max="10000" value={form.priority} onChange={(e) => setValue("priority", Number(e.target.value))} /></Field>
                                    </div>
                                    <div className="flex flex-wrap gap-5 text-sm">
                                        <Check label="Create CRM lead" checked={form.create_lead} disabled={!meta.crm_enabled} onChange={(value) => setValue("create_lead", value)} />
                                        <Check label="Stop after this rule matches" checked={form.stop_after_match} onChange={(value) => setValue("stop_after_match", value)} />
                                        <Check label="Enable immediately" checked={form.is_active} onChange={(value) => setValue("is_active", value)} />
                                    </div>
                                    {!meta.crm_enabled && <p className="text-xs text-slate-400">CRM lead creation becomes available when the CRM module is enabled.</p>}
                                </div>}
                            </section>
                        </div>
                        <DialogFooter className="border-t border-slate-200 px-6 py-4 dark:border-slate-700">
                            <Button type="button" variant="outline" disabled={saving} onClick={reset}>Cancel</Button>
                            <Button type="submit" disabled={saving || !hasAction} className="gap-2">{saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}{editingId ? "Save changes" : "Create automation"}</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-cDarkView">
                <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-700"><h2 className="font-semibold">Automation rules</h2></div>
                {loading ? <div className="flex justify-center p-10"><LoaderCircle className="animate-spin" /></div> : items.length === 0 ? <p className="p-10 text-center text-sm text-slate-500">No automation rules yet.</p> : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">{items.map((item) => (
                        <div key={item.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:justify-between">
                            <div><div className="flex items-center gap-2"><p className="font-medium text-slate-900 dark:text-white">{item.name}</p><span className={`rounded-full px-2 py-0.5 text-xs ${item.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{item.is_active ? "Active" : "Paused"}</span></div><p className="mt-1 text-xs text-slate-500">{labelize(item.trigger)} · Priority {item.priority} · {item.run_count || 0} runs · {item.successful_runs || 0} successful</p></div>
                            <div className="flex gap-2"><Button type="button" size="sm" variant="outline" title="Edit" onClick={() => edit(item)}><Edit3 size={14} /></Button><Button type="button" size="sm" variant="outline" title={item.is_active ? "Pause" : "Enable"} onClick={() => toggle(item)}><Power size={14} /></Button><Button type="button" size="sm" variant="outline" title="Delete" onClick={() => destroy(item)}><Trash2 size={14} /></Button></div>
                        </div>
                    ))}</div>
                )}
            </section>
        </div>
    );
}

function Preset({ icon: Icon, title, description, onClick }) { return <button type="button" onClick={onClick} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-cPrimary300 hover:bg-cPrimary50/40 dark:border-slate-700 dark:bg-cDarkView dark:hover:border-cPrimary700"><span className="rounded-lg bg-cPrimary50 p-2 text-cPrimary600 dark:bg-cPrimary900/30"><Icon size={18} /></span><span><span className="block text-sm font-semibold text-slate-800 dark:text-white">{title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span></span></button>; }
function StepTitle({ number, title }) { return <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white"><span className="flex size-6 items-center justify-center rounded-full bg-cPrimary600 text-xs text-white">{number}</span>{title}</h3>; }
function Field({ label, hint, children }) { return <label className="grid gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200"><span>{label}</span>{children}{hint && <span className="text-xs font-normal text-slate-400">{hint}</span>}</label>; }
function Select({ label, value, onChange, options, empty = "None" }) { return <Field label={label}><select value={value} onChange={(e) => onChange(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">{empty !== null && <option value="">{empty}</option>}{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>; }
function Check({ label, checked, onChange, disabled = false }) { return <label className={`flex items-center gap-2 ${disabled ? "opacity-50" : ""}`}><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-4" />{label}</label>; }
function numberOrNull(value) { return value === "" ? null : Number(value); }
function inboundTrigger(trigger) { return ["incoming_message", "new_conversation", "keyword_match", "inside_business_hours", "outside_business_hours"].includes(trigger); }
function suggestedName(form) {
    if (form.trigger === "keyword_match") return `${form.keyword.trim() || "Keyword"} routing`;
    if (form.trigger === "outside_business_hours") return "After-hours auto reply";
    if (form.trigger === "inside_business_hours") return "Business-hours welcome";
    if (form.trigger === "staff_response_overdue") return `Escalate after ${form.delay_value} minutes`;
    if (form.trigger === "conversation_inactive") return `Close after ${form.delay_value} inactive days`;
    if (form.trigger === "new_conversation") return "New conversation workflow";
    return "Incoming message workflow";
}
