import {
    Bell,
    BellOff,
    Clock3,
    Mail,
    MessageCircle,
    MessageSquareText,
    Pencil,
    Search,
    UserRound,
    UsersRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import ToggleButton from "@backend/components/input/toggle/ToggleButton";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { toastNotify } from "@backend/utils/toast";

import { notificationRuleService } from "./notificationRuleService";

const CHANNEL_ICONS = { email: Mail, sms: MessageSquareText, whatsapp: MessageCircle };
const GRID = "md:grid md:grid-cols-[minmax(0,1fr)_repeat(3,7.5rem)] md:items-center";

/**
 * Settings > Notifications > Rules: every message the modules send, with a switch per channel. A channel a message
 * cannot use shows "—"; messages staff send by hand (a voucher) show that staff choose the channels each time.
 */
export default function MessageRules({ hasOtherRules = false, onEditEmail }) {
    const [data, setData] = useState(null);
    const [search, setSearch] = useState("");
    const [moduleFilter, setModuleFilter] = useState("");
    const [saving, setSaving] = useState({});
    const [editing, setEditing] = useState(null);

    useEffect(() => {
        notificationRuleService
            .list()
            .then((response) => setData(response.data?.data || { modules: [], channels: [] }))
            .catch((error) => {
                setData({ modules: [], channels: [] });
                toastNotify.error(error.response?.data?.message || "Could not load the rules.");
            });
    }, []);

    const replaceRow = (row) =>
        setData((current) => ({
            ...current,
            modules: current.modules.map((module) => ({
                ...module,
                messages: module.messages.map((message) => (message.id === row.id ? row : message)),
            })),
        }));

    const toggle = async (message, channel, enabled) => {
        // WhatsApp needs an approved template before it can go on.
        if (enabled && channel === "whatsapp" && !message.channels.whatsapp?.provider_template) {
            setEditing({ message, channel, enableAfterSave: true });
            return;
        }

        const key = `${message.id}.${channel}`;
        setSaving((current) => ({ ...current, [key]: true }));
        try {
            const response = await notificationRuleService.toggle(message.id, channel, enabled);
            replaceRow(response.data?.data);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not update the rule.");
        } finally {
            setSaving((current) => ({ ...current, [key]: false }));
        }
    };

    const modules = useMemo(() => {
        const term = search.trim().toLowerCase();

        return (data?.modules || [])
            .filter((module) => !moduleFilter || module.id === moduleFilter)
            .map((module) => ({
                ...module,
                messages: module.messages.filter(
                    (message) =>
                        !term ||
                        `${message.name} ${message.trigger || ""} ${message.description || ""}`
                            .toLowerCase()
                            .includes(term)
                ),
            }))
            .filter((module) => module.messages.length);
    }, [data, moduleFilter, search]);

    if (!data) {
        return (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Loading notification rules…
            </div>
        );
    }

    if (!data.modules.length) {
        return hasOtherRules ? null : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
                <Bell className="mx-auto size-8 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-800">No messages yet</p>
                <p className="mt-1 text-xs text-slate-500">
                    Messages appear here when you enable modules that send them, such as Ecommerce
                    or Support Tickets.
                </p>
            </div>
        );
    }

    const channels = data.channels || [];

    return (
        <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h4 className="font-semibold text-slate-950">Customer messages</h4>
                    <p className="mt-0.5 text-xs text-slate-500">
                        Choose how each message reaches people. SMS and WhatsApp are off until you
                        switch them on.
                    </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                    <label className="relative block">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search messages"
                            title="Search messages by name"
                            className="h-9 w-full rounded-md border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-slate-400 sm:w-56"
                        />
                    </label>
                    {data.modules.length > 1 ? (
                        <select
                            value={moduleFilter}
                            onChange={(event) => setModuleFilter(event.target.value)}
                            title="Show one module only"
                            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
                        >
                            <option value="">All modules</option>
                            {data.modules.map((module) => (
                                <option key={module.id} value={module.id}>
                                    {module.label}
                                </option>
                            ))}
                        </select>
                    ) : null}
                </div>
            </div>

            <div
                className={`sticky top-0 z-10 hidden border-b border-slate-200 bg-slate-50 px-4 py-2.5 ${GRID}`}
            >
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Message
                </span>
                {channels.map((channel) => (
                    <ChannelHeader key={channel.value} channel={channel} />
                ))}
            </div>

            {modules.length ? (
                modules.map((module) => (
                    <div key={module.id}>
                        <p className="border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            {module.label}
                            <span className="ml-1.5 font-normal normal-case text-slate-400">
                                {module.messages.length}
                            </span>
                        </p>
                        {module.messages.map((message) => (
                            <MessageRow
                                key={message.id}
                                message={message}
                                channels={channels}
                                saving={saving}
                                onToggle={toggle}
                                onEdit={(channel) =>
                                    // Email has its full editor in Email Templates; SMS / WhatsApp edit here.
                                    channel === "email"
                                        ? onEditEmail?.(message.id)
                                        : setEditing({ message, channel })
                                }
                            />
                        ))}
                    </div>
                ))
            ) : (
                <p className="p-6 text-center text-sm text-slate-500">
                    No message matches your search.
                </p>
            )}

            <TextDialog
                editing={editing}
                whatsappTemplates={data.whatsapp_templates || []}
                onClose={() => setEditing(null)}
                onSaved={(row) => {
                    const { channel, enableAfterSave } = editing;
                    replaceRow(row);
                    setEditing(null);
                    // Turned on before a template was chosen: finish what the admin asked for.
                    if (enableAfterSave && row.channels[channel]?.provider_template) {
                        toggle(row, channel, true);
                    }
                }}
            />
        </section>
    );
}

function ChannelHeader({ channel }) {
    const Icon = CHANNEL_ICONS[channel.value];

    return (
        <div className="text-center">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Icon className="size-3.5" />
                {channel.label}
            </span>
            {channel.configured ? (
                <span className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-emerald-700">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Ready
                </span>
            ) : (
                <a
                    href={`/admin/settings?tab=communication&channel=${channel.value}`}
                    title={`Connect a ${channel.label} account so these messages can go out`}
                    className="mt-0.5 block text-[10px] font-medium text-blue-700 hover:underline"
                >
                    Set up {channel.label}
                </a>
            )}
        </div>
    );
}

function MessageRow({ message, channels, saving, onToggle, onEdit }) {
    const staffSends = message.sent_by === "staff";
    const AudienceIcon = message.audience === "staff" ? UsersRound : UserRound;

    return (
        <div className={`border-b border-slate-100 px-4 py-3.5 last:border-b-0 ${GRID}`}>
            <div className="min-w-0 pr-4">
                <p className="text-sm font-semibold text-slate-900">{message.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {message.trigger ? (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock3 className="size-3" />
                            {message.trigger}
                        </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        <AudienceIcon className="size-3" />
                        {message.audience === "staff" ? "Staff" : "Customer"}
                    </span>
                    {staffSends ? (
                        <span className="rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700">
                            Staff choose channels when sending
                        </span>
                    ) : null}
                </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 md:contents">
                {channels.map((channel) => (
                    <ChannelCell
                        key={channel.value}
                        channel={channel}
                        rule={message.channels[channel.value]}
                        staffSends={staffSends}
                        busy={Boolean(saving[`${message.id}.${channel.value}`])}
                        messageName={message.name}
                        onToggle={(value) => onToggle(message, channel.value, value)}
                        onEdit={() => onEdit(channel.value)}
                    />
                ))}
            </div>
        </div>
    );
}

function ChannelCell({ channel, rule, staffSends, busy, messageName, onToggle, onEdit }) {
    const label = (
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 md:hidden">
            {channel.label}
        </span>
    );

    if (!rule && !staffSends) {
        return (
            <div
                className="flex flex-col items-center gap-1 rounded-md bg-slate-50 py-2 md:bg-transparent md:py-0"
                title={`${channel.label} is not available for this message`}
            >
                {label}
                <span className="text-sm text-slate-300">—</span>
            </div>
        );
    }

    const isEmail = channel.value === "email";
    const editLink = (
        <button
            type="button"
            onClick={onEdit}
            title={
                isEmail
                    ? `Edit the email of "${messageName}" in Email Templates`
                    : `Edit the ${channel.label} text of "${messageName}"`
            }
            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
        >
            <Pencil className="size-3" />
            {isEmail ? "Edit email" : "Edit text"}
        </button>
    );

    if (staffSends) {
        return (
            <div className="flex flex-col items-center gap-1 rounded-md bg-slate-50 py-2 md:bg-transparent md:py-0">
                {label}
                <span className="text-[11px] text-slate-400">When sending</span>
                {/* Staff pick the channels, but the email content is still edited here. */}
                {isEmail && rule ? editLink : null}
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center gap-1 rounded-md bg-slate-50 py-2 md:bg-transparent md:py-0">
            {label}
            <ToggleButton
                size="sm"
                isActive={rule.enabled}
                activeColor="green"
                inactiveColor="gray"
                activeIcon={<Bell />}
                inactiveIcon={<BellOff />}
                tooltip={false}
                disabled={busy}
                title={`${rule.enabled ? "Stop" : "Start"} sending "${messageName}" by ${channel.label}`}
                onClick={onToggle}
            />
            {rule.recommended && !rule.enabled ? (
                <span
                    className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                    title={`${channel.label} works well for this message; switch it on to use it`}
                >
                    Recommended
                </span>
            ) : null}
            {editLink}
        </div>
    );
}

/** SMS needs one part per 160 plain characters (70 with emoji or non-Latin letters). */
function smsParts(text) {
    const unicode = /[^\x20-\x7E\n\r]/.test(text);
    const single = unicode ? 70 : 160;
    const multi = unicode ? 67 : 153;

    return text.length <= single ? 1 : Math.ceil(text.length / multi);
}

function TextDialog({ editing, whatsappTemplates, onClose, onSaved }) {
    const rule = editing ? editing.message.channels[editing.channel] : null;
    const [body, setBody] = useState("");
    const [providerTemplate, setProviderTemplate] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setBody(rule?.body || "");
        setProviderTemplate(rule?.provider_template || "");
    }, [rule]);

    if (!editing || !rule) return null;

    const whatsapp = editing.channel === "whatsapp";
    const channelLabel = whatsapp ? "WhatsApp" : "SMS";

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const response = await notificationRuleService.updateText(editing.message.id, {
                channel: editing.channel,
                body,
                provider_template: whatsapp ? providerTemplate || null : null,
            });
            toastNotify.success(`${channelLabel} text saved.`);
            onSaved(response.data?.data);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not save the text.");
        } finally {
            setSaving(false);
        }
    };

    const insert = (variable) => setBody((current) => `${current}{{${variable}}}`);

    return (
        <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {channelLabel} text: {editing.message.name}
                    </DialogTitle>
                    <DialogDescription>
                        Values in {"{{ }}"} are filled in for each person when the message goes out.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={save} className="space-y-4">
                    {whatsapp ? (
                        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                            <span>Approved WhatsApp template</span>
                            <select
                                value={providerTemplate}
                                onChange={(event) => setProviderTemplate(event.target.value)}
                                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="">Not chosen (WhatsApp stays off)</option>
                                {whatsappTemplates.map((template) => (
                                    <option key={template.name} value={template.name}>
                                        {template.name} ({template.language})
                                    </option>
                                ))}
                            </select>
                            <span className="block text-xs font-normal leading-5 text-slate-500">
                                WhatsApp only delivers business messages through a template Meta
                                approved. Pick one with a single variable; it is filled with the
                                text below.
                                {whatsappTemplates.length === 0
                                    ? " No approved template yet: add one under Communication > WhatsApp."
                                    : ""}
                            </span>
                        </label>
                    ) : null}

                    <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                        <span>Message text</span>
                        <textarea
                            value={body}
                            onChange={(event) => setBody(event.target.value)}
                            rows={5}
                            maxLength={1000}
                            className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm leading-6 outline-none focus:border-slate-400"
                        />
                        {!whatsapp ? (
                            <span className="block text-xs font-normal text-slate-500">
                                About {body.length} characters, {smsParts(body)} SMS part
                                {smsParts(body) === 1 ? "" : "s"} before values are filled in.
                            </span>
                        ) : null}
                    </label>

                    <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                            Insert a value
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                            {/* email_note: "Full details are in your email." when an email goes too. */}
                            {[...editing.message.variables, "email_note", "site_name"].map(
                                (variable) => (
                                    <button
                                        key={variable}
                                        type="button"
                                        onClick={() => insert(variable)}
                                        title={`Insert {{${variable}}}`}
                                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                                    >
                                        {variable}
                                    </button>
                                )
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                        <button
                            type="button"
                            onClick={() => setBody(rule.default_body || "")}
                            title="Put the original text back"
                            className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
                        >
                            Restore default text
                        </button>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={saving}
                                title="Close without saving"
                                className="h-9 rounded-md border border-slate-200 px-4 text-sm font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving || !body.trim()}
                                title={`Save the ${channelLabel} text`}
                                className="h-9 rounded-md bg-slate-950 px-4 text-sm font-medium text-white disabled:opacity-60"
                            >
                                {saving ? "Saving…" : "Save"}
                            </button>
                        </div>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
