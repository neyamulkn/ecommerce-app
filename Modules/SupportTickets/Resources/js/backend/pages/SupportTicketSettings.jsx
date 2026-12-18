import { Bell, Bot, ChevronRight, Headphones, ImagePlus, Loader2, Save, Settings, Timer, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { PRIORITIES, supportTicketService } from "../services/supportTicketService";

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm outline-none transition focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const labelClass = "mb-1.5 block text-fs14 font-medium text-cGray700 dark:text-cGray300";
const card = "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-cDarkView";

const navItems = [
    { id: "general", icon: Settings, label: "General" },
    { id: "customer_portal", icon: Headphones, label: "Customer Portal" },
    { id: "automation", icon: Bot, label: "Automation" },
    { id: "sla", icon: Timer, label: "SLA Policies" },
    { id: "notifications", icon: Bell, label: "Notifications" },
];

function Toggle({ checked, onChange, disabled = false }) {
    return (
        <button type="button" disabled={disabled} onClick={() => onChange(!checked)} className={`relative h-6 w-11 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-cPrimary600" : "bg-slate-200 dark:bg-slate-700"}`}>
            <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? "right-1" : "left-1"}`} />
        </button>
    );
}

function Field({ label, hint, inline = false, children }) {
    return (
        <div className={`flex ${inline ? "items-center justify-between gap-4" : "flex-col gap-1.5"}`}>
            <div><p className={labelClass}>{label}</p>{hint && <p className="text-xs italic text-cTextLightGray">{hint}</p>}</div>
            {children}
        </div>
    );
}

export default function SupportTicketSettings() {
    const can = useCan();
    const canEditSettings = can("support-tickets-settings-edit");
    const [active, setActive] = useState("general");
    const [settings, setSettings] = useState(null);
    const [eligibleStaff, setEligibleStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [avatarFile, setAvatarFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState(null);
    const [removeAvatar, setRemoveAvatar] = useState(false);

    useEffect(() => {
        supportTicketService.settings()
            .then((response) => {
                const loadedSettings = response.data?.data?.settings || null;
                setSettings(loadedSettings);
                setAvatarPreview(loadedSettings?.customer_portal?.support_avatar_url || null);
                setEligibleStaff(response.data?.data?.eligible_staff || []);
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Could not load support ticket settings."))
            .finally(() => setLoading(false));
    }, []);

    const setValue = (section, key, value) => {
        setSettings((current) => ({
            ...current,
            [section]: { ...current[section], [key]: value },
        }));
    };

    const setSla = (priority, key, value) => {
        setSettings((current) => ({
            ...current,
            sla: {
                ...current.sla,
                [priority]: { ...current.sla[priority], [key]: Number(value) },
            },
        }));
    };

    const toggleEligibleStaff = (staffId) => {
        const current = settings.automation.eligible_staff_ids || [];
        setValue("automation", "eligible_staff_ids", current.includes(staffId)
            ? current.filter((id) => id !== staffId)
            : [...current, staffId]);
    };

    useEffect(() => () => {
        if (avatarPreview?.startsWith("blob:")) URL.revokeObjectURL(avatarPreview);
    }, [avatarPreview]);

    const handleAvatarSelect = (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            toastNotify.error("Avatar must be a JPG, PNG, or WebP image.");
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            toastNotify.error("Avatar must not exceed 2 MB.");
            return;
        }

        setAvatarFile(file);
        setRemoveAvatar(false);
        setAvatarPreview(URL.createObjectURL(file));
    };

    const removeSupportAvatar = () => {
        setAvatarFile(null);
        setRemoveAvatar(true);
        setAvatarPreview(null);
    };
    const save = async () => {
        if (!canEditSettings) return;
        setSaving(true);
        try {
            const response = await supportTicketService.saveSettings({ settings, supportAvatar: avatarFile, removeSupportAvatar: removeAvatar });
            const savedSettings = response.data?.data?.settings || settings;
            setSettings(savedSettings);
            setAvatarFile(null);
            setRemoveAvatar(false);
            setAvatarPreview(savedSettings.customer_portal?.support_avatar_url || null);
            toastNotify.success(response.data?.message || "Support ticket settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not save support ticket settings.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="flex min-h-64 items-center justify-center"><Loader2 className="animate-spin text-cPrimary600" /></div>;
    }

    if (!settings) {
        return <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">Support ticket settings are unavailable.</div>;
    }

    return (
        <div className="space-y-5">
            <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>
                <p className="mt-1 text-sm text-slate-500">Backend-driven defaults, workload automation, SLA targets, and notification rules.</p>
            </div>

            <div className="grid gap-5 xl:grid-cols-[220px_1fr]">
                <nav className={`${card} h-fit p-2`}>
                    {navItems.map(({ id, icon: Icon, label }) => (
                        <button key={id} type="button" onClick={() => setActive(id)} className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${active === id ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900"}`}>
                            <span className="flex items-center gap-2.5"><Icon size={16} />{label}</span>
                            {active !== id && <ChevronRight size={14} className="text-slate-300" />}
                        </button>
                    ))}
                </nav>

                <div className="space-y-5">
                    {active === "general" && (
                        <div className={`${card} space-y-4 p-5`}>
                            <h3 className="font-semibold text-slate-900 dark:text-white">Ticket defaults</h3>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Ticket number prefix"><input value={settings.general.ticket_prefix} onChange={(event) => setValue("general", "ticket_prefix", event.target.value.toUpperCase())} className={inputClass} /></Field>
                                <Field label="Default priority">
                                    <select value={settings.general.default_priority} onChange={(event) => setValue("general", "default_priority", event.target.value)} className={inputClass}>
                                        {PRIORITIES.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}
                                    </select>
                                </Field>
                                <Field label="Auto-close after (days)" hint="Used by the scheduled close workflow."><input type="number" min={1} max={365} value={settings.general.auto_close_days} onChange={(event) => setValue("general", "auto_close_days", Number(event.target.value))} className={inputClass} /></Field>
                                <Field label="Max attachment size (MB)"><input type="number" min={1} max={50} value={settings.general.max_file_mb} onChange={(event) => setValue("general", "max_file_mb", Number(event.target.value))} className={inputClass} /></Field>
                            </div>
                            <Field label="Allow customer to close tickets" hint="Reserved for the customer portal workflow; it does not affect the admin panel." inline>
                                <Toggle checked={settings.general.allow_customer_close} onChange={(value) => setValue("general", "allow_customer_close", value)} disabled />
                            </Field>
                        </div>
                    )}

                    {active === "customer_portal" && (
                        <div className={`${card} space-y-5 p-5`}>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white">Customer-facing support identity</h3>
                                <p className="mt-1 text-xs text-slate-500">Controls how staff replies and ticket assignment appear in the customer portal. Admin pages always show actual staff names.</p>
                            </div>

                            <Field label="Show agent name to customers" hint="When enabled, customers see the replying agent's name and profile photo." inline>
                                <Toggle checked={settings.customer_portal.show_agent_name} onChange={(value) => setValue("customer_portal", "show_agent_name", value)} />
                            </Field>

                            <Field label="Support display name" hint="Used when agent names are hidden and as the fallback identity.">
                                <input maxLength={80} required value={settings.customer_portal.support_name} onChange={(event) => setValue("customer_portal", "support_name", event.target.value)} placeholder="Support Team" className={inputClass} />
                            </Field>

                            <div>
                                <p className={labelClass}>Support avatar</p>
                                <p className="mb-3 text-xs italic text-cTextLightGray">JPG, PNG, or WebP. Maximum 2 MB; square images work best.</p>
                                <div className="flex flex-wrap items-center gap-4">
                                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                                        {avatarPreview ? <img src={avatarPreview} alt="Support avatar preview" className="size-full object-cover" /> : <Headphones size={26} />}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-cDarkView dark:text-slate-200">
                                            <ImagePlus size={16} /> {avatarPreview ? "Change avatar" : "Upload avatar"}
                                            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarSelect} className="sr-only" />
                                        </label>
                                        {avatarPreview ? (
                                            <button type="button" onClick={removeSupportAvatar} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50">
                                                <Trash2 size={16} /> Remove
                                            </button>
                                        ) : null}
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-900/40 dark:bg-blue-950/20">
                                <p className="text-xs font-semibold uppercase tracking-wide text-blue-500">Customer preview</p>
                                <div className="mt-3 flex items-center gap-3">
                                    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-blue-700 shadow-sm">
                                        {avatarPreview ? <img src={avatarPreview} alt="" className="size-full object-cover" /> : <Headphones size={18} />}
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-slate-900 dark:text-white">{settings.customer_portal.show_agent_name ? "Agent Name" : settings.customer_portal.support_name || "Support Team"}</p>
                                        <p className="text-xs text-slate-500">{settings.customer_portal.show_agent_name ? "The agent profile photo is preferred; this avatar is the fallback." : "This identity is used for every public staff reply."}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    {active === "automation" && (
                        <div className={`${card} space-y-5 p-5`}>
                            <Field label="Automatic assignment" hint="Assign new unowned tickets to the eligible agent with the fewest active tickets." inline>
                                <Toggle checked={settings.automation.auto_assignment_enabled} onChange={(value) => setValue("automation", "auto_assignment_enabled", value)} />
                            </Field>
                            <Field label="Calculate SLA due date" hint="When no due date is entered, calculate it from priority." inline>
                                <Toggle checked={settings.automation.set_sla_due_date} onChange={(value) => setValue("automation", "set_sla_due_date", value)} />
                            </Field>
                            <Field label="Start progress on first staff reply" hint="Automatically move an open ticket to In Progress." inline>
                                <Toggle checked={settings.automation.start_progress_on_staff_reply} onChange={(value) => setValue("automation", "start_progress_on_staff_reply", value)} />
                            </Field>
                            <div>
                                <p className={labelClass}>Eligible support staff</p>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {eligibleStaff.map((staff) => (
                                        <label key={staff.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700">
                                            <input type="checkbox" checked={(settings.automation.eligible_staff_ids || []).includes(staff.id)} onChange={() => toggleEligibleStaff(staff.id)} />
                                            <span><span className="block text-sm font-medium">{staff.name}</span><span className="block text-xs text-slate-400">{staff.email}</span></span>
                                        </label>
                                    ))}
                                </div>
                                {eligibleStaff.length === 0 && <p className="text-sm text-slate-500">No active staff with Support Tickets access were found.</p>}
                            </div>
                        </div>
                    )}

                    {active === "sla" && (
                        <div className={`${card} overflow-hidden`}>
                            <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><p className="font-semibold">SLA targets by priority</p><p className="text-xs text-slate-500">Hours are applied by the backend when tickets are created.</p></div>
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 text-xs uppercase text-slate-400 dark:bg-slate-900/50"><tr><th className="px-5 py-3 text-left">Priority</th><th className="px-5 py-3 text-left">First response hours</th><th className="px-5 py-3 text-left">Resolution hours</th></tr></thead>
                                <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                                    {PRIORITIES.slice().reverse().map((priority) => (
                                        <tr key={priority.value}>
                                            <td className="px-5 py-4 font-semibold">{priority.label}</td>
                                            <td className="px-5 py-4"><input type="number" min={1} value={settings.sla[priority.value].first_response_hours} onChange={(event) => setSla(priority.value, "first_response_hours", event.target.value)} className={inputClass} /></td>
                                            <td className="px-5 py-4"><input type="number" min={1} value={settings.sla[priority.value].resolution_hours} onChange={(event) => setSla(priority.value, "resolution_hours", event.target.value)} className={inputClass} /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {active === "notifications" && (
                        <div className={`${card} space-y-3 p-5`}>
                            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-700 dark:border-blue-900/40 dark:bg-blue-950/20 dark:text-blue-300">
                                In-app staff notifications are active. Customer email delivery uses the global email provider and queue configuration.
                            </div>
                            {[
                                ["new_ticket", "New ticket created", "Notify support staff"],
                                ["reply", "Customer replied", "Used when the customer portal reply workflow is enabled"],
                                ["status_change", "Status changed", "Notify the customer"],
                                ["assigned", "Ticket assigned", "Notify the assigned agent"],
                                ["overdue", "SLA breach / overdue", "Notify agent and supervisor"],
                                ["customer_email", "Customer email", "Send customer-facing ticket emails"],
                            ].map(([key, label, hint]) => (
                                <div key={key} className="flex items-center justify-between rounded-xl border border-cGray100 px-4 py-3 dark:border-cDarkCharcoal">
                                    <div><p className="text-sm font-medium">{label}</p><p className="text-xs text-cTextLightGray">{hint}</p></div>
                                    <Toggle checked={settings.notifications[key]} onChange={(value) => setValue("notifications", key, value)} />
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
                        {canEditSettings ? <Button type="button" className="gap-2" onClick={save} disabled={saving}>
                            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Save settings
                        </Button> : null}
                    </div>
                </div>
            </div>
        </div>
    );
}
