import { Check, Edit3, LoaderCircle, Plus, Tag, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { Input } from "@backend/components/ui/input";
import { toastNotify } from "@backend/utils/toast";

import { conversationsService } from "../services/conversationsService";

const LABEL_COLORS = [
    { name: "Slate", value: "#64748b" },
    { name: "Blue", value: "#2563eb" },
    { name: "Emerald", value: "#059669" },
    { name: "Amber", value: "#d97706" },
    { name: "Red", value: "#dc2626" },
    { name: "Violet", value: "#7c3aed" },
    { name: "Cyan", value: "#0891b2" },
    { name: "Pink", value: "#db2777" },
];

const EMPTY_TEAM = { name: "", description: "", manager_id: "", member_ids: [], member_statuses: {}, is_active: true };

export function TeamsManager({ staff = [], onChanged }) {
    const [teams, setTeams] = useState([]);
    const [form, setForm] = useState(EMPTY_TEAM);
    const [editingId, setEditingId] = useState(null);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    const load = () => conversationsService.teams.list().then((response) => setTeams(response.data?.data || []));
    useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const close = () => {
        setOpen(false);
        setEditingId(null);
        setForm(EMPTY_TEAM);
    };

    const create = () => {
        setEditingId(null);
        setForm(EMPTY_TEAM);
        setOpen(true);
    };

    const edit = (team) => {
        setEditingId(team.id);
        setForm({
            name: team.name || "",
            description: team.description || "",
            manager_id: team.manager_id || "",
            member_ids: (team.members || []).map((member) => member.id),
            member_statuses: Object.fromEntries((team.members || []).map((member) => [member.id, member.pivot?.assignment_status || "available"])),
            is_active: Boolean(team.is_active),
        });
        setOpen(true);
    };

    const save = async (event) => {
        event.preventDefault();
        if (!form.name.trim()) return;
        setSaving(true);
        try {
            const wasEditing = Boolean(editingId);
            const payload = { ...form, name: form.name.trim(), description: form.description.trim() || null };
            if (editingId) await conversationsService.teams.update(editingId, payload);
            else await conversationsService.teams.create(payload);
            close();
            await load();
            onChanged?.();
            toastNotify.success(wasEditing ? "Team updated." : "Team created.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save team.");
        } finally {
            setSaving(false);
        }
    };

    const toggleMember = (id) => setForm((current) => {
        const selected = current.member_ids.includes(id);
        const statuses = { ...current.member_statuses };
        if (selected) delete statuses[id];
        else statuses[id] = "available";

        return {
            ...current,
            member_ids: selected ? current.member_ids.filter((memberId) => memberId !== id) : [...current.member_ids, id],
            member_statuses: statuses,
        };
    });

    const setMemberStatus = (id, status) => setForm((current) => ({
        ...current,
        member_statuses: { ...current.member_statuses, [id]: status },
    }));

    const remove = async (team) => {
        if (!window.confirm(`Delete team "${team.name}"?`)) return;
        try {
            await conversationsService.teams.destroy(team.id);
            await load();
            onChanged?.();
            toastNotify.success("Team removed.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "This team may still be in use.");
        }
    };

    return <Manager title="Teams" description="Group staff for inbox routing, assignment, and automations." icon={Users} action={<Button type="button" size="sm" className="gap-1" onClick={create}><Plus size={14} />Add team</Button>}>
        <div className="grid gap-3 md:grid-cols-2">
            {teams.map((team) => <div key={team.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex items-start justify-between gap-3">
                    <div><div className="flex items-center gap-2"><p className="text-sm font-semibold text-slate-800 dark:text-white">{team.name}</p>{!team.is_active && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">Inactive</span>}</div>{team.description && <p className="mt-1 text-xs text-slate-500">{team.description}</p>}{team.manager && <p className="mt-1 text-xs font-medium text-slate-500">Manager: {team.manager.name}</p>}</div>
                    <div className="flex gap-1"><button type="button" title="Edit team and staff" onClick={() => edit(team)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cPrimary600 dark:hover:bg-slate-800"><Edit3 size={14} /></button><button type="button" title="Delete team" onClick={() => remove(team)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={14} /></button></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">{(team.members || []).map((member) => { const available = (member.pivot?.assignment_status || "available") === "available"; return <span key={member.id} title={`${member.email} · ${availabilityLabel(member.pivot?.assignment_status)}`} className={`rounded-full px-2 py-1 text-[11px] font-medium ${available ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}>{member.name}{!available && ` · ${availabilityLabel(member.pivot?.assignment_status)}`}</span>; })}{!team.members?.length && <span className="text-xs text-amber-600">No staff assigned</span>}</div>
            </div>)}
            {!teams.length && <Empty text="No teams created yet." />}
        </div>

        <Dialog open={open} onOpenChange={(value) => { if (!value && !saving) close(); }}>
            <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-xl">
                <DialogHeader><DialogTitle>{editingId ? "Edit team" : "Create team"}</DialogTitle><DialogDescription>Select the staff who should receive and work on this team's conversations.</DialogDescription></DialogHeader>
                <form onSubmit={save} className="flex min-h-0 flex-1 flex-col gap-4">
                    <div className="space-y-4 overflow-y-auto pr-1">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="grid gap-1.5 text-sm font-medium"><span>Team name</span><Input autoFocus required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Orders Team" /></label>
                            <label className="grid gap-1.5 text-sm font-medium"><span>Status</span><select value={form.is_active ? "1" : "0"} onChange={(event) => setForm((current) => ({ ...current, is_active: event.target.value === "1" }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="1">Active</option><option value="0">Inactive</option></select></label>
                        </div>
                        <label className="grid gap-1.5 text-sm font-medium"><span>Description (optional)</span><Input value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Handles order-related conversations" /></label>
                        <label className="grid gap-1.5 text-sm font-medium"><span>Team manager</span><select value={form.manager_id} onChange={(event) => setForm((current) => ({ ...current, manager_id: event.target.value ? Number(event.target.value) : "" }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">No manager notification</option>{staff.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><span className="text-xs font-normal text-slate-400">Receives overdue and escalation notifications.</span></label>
                        <div><div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Team staff</p><span className="text-xs text-slate-400">{form.member_ids.length} selected</span></div>
                            <div className="grid max-h-72 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">{staff.map((member) => { const selected = form.member_ids.includes(member.id); return <div key={member.id} className={`flex flex-col gap-2 rounded-md border px-3 py-2.5 text-sm sm:flex-row sm:items-center ${selected ? "border-cPrimary300 bg-cPrimary50 text-cPrimary800 dark:bg-cPrimary900/20" : "border-transparent bg-slate-50 dark:bg-slate-800"}`}><label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2"><input type="checkbox" checked={selected} onChange={() => toggleMember(member.id)} className="size-4" /><span className="min-w-0"><span className="block truncate font-medium">{member.name}</span><span className="block truncate text-xs text-slate-400">{member.email}</span></span></label>{selected && <select aria-label={`${member.name} availability`} value={form.member_statuses[member.id] || "available"} onChange={(event) => setMemberStatus(member.id, event.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-xs"><option value="available">Available</option><option value="offline">Not accepting chats</option><option value="on_leave">On leave</option></select>}</div>; })}{!staff.length && <p className="p-4 text-center text-sm text-slate-400">No admin staff are available.</p>}</div>
                            <p className="mt-2 text-xs text-slate-400">Auto-assignment skips inactive users, staff not accepting chats, and staff on leave.</p>
                        </div>
                    </div>
                    <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={close}>Cancel</Button><Button type="submit" disabled={saving} className="gap-2">{saving && <LoaderCircle size={14} className="animate-spin" />}{editingId ? "Save team" : "Create team"}</Button></DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    </Manager>;
}

function availabilityLabel(status) {
    if (status === "offline") return "Not accepting";
    if (status === "on_leave") return "On leave";
    return "Available";
}

export function LabelsManager({ embedded = false, onChanged }) {
    const [labels, setLabels] = useState([]);
    const [name, setName] = useState("");
    const [color, setColor] = useState(LABEL_COLORS[0].value);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);

    const load = () => conversationsService.labels.list().then((response) => setLabels(response.data?.data || []));
    useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const create = async (event) => {
        event.preventDefault();
        if (!name.trim()) return;
        setSaving(true);
        try {
            const wasEditing = editingId !== null;
            const payload = { name: name.trim(), color };
            if (wasEditing) await conversationsService.labels.update(editingId, payload);
            else await conversationsService.labels.create(payload);
            resetForm();
            await load();
            onChanged?.();
            toastNotify.success(wasEditing ? "Label updated." : "Label created.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save label.");
        } finally {
            setSaving(false);
        }
    };

    const edit = (label) => {
        setEditingId(label.id);
        setName(label.name || "");
        setColor(validHexColor(label.color) ? label.color : LABEL_COLORS[0].value);
    };

    const resetForm = () => {
        setEditingId(null);
        setName("");
        setColor(LABEL_COLORS[0].value);
    };

    const remove = async (label) => {
        if (!window.confirm(`Delete label "${label.name}"? Existing conversations will keep their historical label value.`)) return;
        try {
            await conversationsService.labels.destroy(label.id);
            await load();
            onChanged?.();
            toastNotify.success("Label removed.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "This label may still be in use.");
        }
    };

    const content = <>
        <form onSubmit={create} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-white">{editingId ? "Edit label" : "New label"}</p>
                    <p className="text-xs text-slate-500">{editingId ? "Changes apply everywhere this label is used." : "Create a reusable inbox label."}</p>
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <label className="grid gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                    <span>Label name</span>
                    <Input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Order Inquiry" maxLength={50} />
                </label>
                <div className="flex items-center gap-2">
                    <Button type="submit" size="sm" title={editingId ? "Save label changes" : "Create label"} disabled={!name.trim() || saving} className="gap-1 whitespace-nowrap">
                        {saving ? <LoaderCircle size={14} className="animate-spin" /> : editingId ? <Check size={14} /> : <Plus size={14} />}
                        {editingId ? "Save changes" : "Add label"}
                    </Button>
                    {editingId && <Button type="button" variant="outline" size="sm" title="Cancel label editing" disabled={saving} onClick={resetForm} className="px-3">Cancel</Button>}
                </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 pt-3 dark:border-slate-700 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">Choose a color</p>
                    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Label color">
                        {LABEL_COLORS.map((item) => {
                            const selected = color === item.value;

                            return <button
                                key={item.value}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                aria-label={item.name}
                                title={item.name}
                                onClick={() => setColor(item.value)}
                                className={`flex size-8 items-center justify-center rounded-full text-white transition hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cPrimary500 focus-visible:ring-offset-2 ${selected ? "ring-2 ring-cPrimary500 ring-offset-2 dark:ring-offset-slate-900" : ""}`}
                                style={{ backgroundColor: item.value }}
                            >
                                {selected && <Check size={15} strokeWidth={3} />}
                            </button>;
                        })}
                        <label title="Choose a custom label color" className="ml-1 flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:border-cPrimary300 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
                            <input
                                type="color"
                                aria-label="Custom label color"
                                value={color}
                                onChange={(event) => setColor(event.target.value)}
                                className="size-6 cursor-pointer rounded border-0 bg-transparent p-0"
                            />
                            Custom
                        </label>
                    </div>
                </div>

                <div className="sm:text-right">
                    <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">Preview</p>
                    <span className="inline-flex max-w-48 truncate rounded-full border px-3 py-1 text-xs font-medium" style={{ borderColor: `${color}55`, backgroundColor: `${color}14`, color }}>
                        {name.trim() || "Label preview"}
                    </span>
                </div>
            </div>
        </form>
        <div className="flex flex-wrap gap-2">
            {labels.map((label) => <Pill key={label.id} label={label.name} color={label.color} isSystem={label.is_system} onEdit={() => edit(label)} onRemove={() => remove(label)} />)}
            {!labels.length && <Empty text="No labels created yet." />}
        </div>
    </>;

    return embedded
        ? <div className="space-y-4">{content}</div>
        : <Manager title="Labels" description="Create labels used to organize inbox conversations and contacts." icon={Tag}>{content}</Manager>;
}

function Manager({ title, description, icon: Icon, action, children }) {
    return <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-700"><div className="flex items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 text-sm font-semibold"><Icon size={15} />Manage {title}</h3><p className="mt-1 text-xs text-slate-500">{description}</p></div>{action}</div>{children}</div>;
}

function Pill({ label, color, isSystem, onEdit, onRemove }) {
    return <span className="inline-flex items-center gap-1 rounded-full border py-1 pl-3 pr-1.5 text-xs font-medium" style={color ? { borderColor: `${color}55`, backgroundColor: `${color}14`, color } : undefined}>
        <span className="mr-1 max-w-48 truncate">{label}</span>
        <button type="button" title={`Edit ${label}`} aria-label={`Edit ${label}`} onClick={onEdit} className="rounded-full p-1 opacity-60 hover:bg-white/70 hover:opacity-100 dark:hover:bg-slate-900/50"><Edit3 size={12} /></button>
        {!isSystem && <button type="button" title={`Delete ${label}`} aria-label={`Delete ${label}`} onClick={onRemove} className="rounded-full p-1 opacity-60 hover:bg-white/70 hover:text-red-600 hover:opacity-100 dark:hover:bg-slate-900/50"><Trash2 size={12} /></button>}
    </span>;
}

function Empty({ text }) { return <p className="text-sm text-slate-400">{text}</p>; }

function validHexColor(color) {
    return /^#[0-9a-f]{6}$/i.test(color || "");
}
