import {
    Bell,
    BellOff,
    CheckCircle2,
    Info,
    Mail,
    MessageSquareText,
    UsersRound,
    UserRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import ToggleButton from "@backend/components/input/toggle/ToggleButton";
import { SettingsTabs } from "@backend/pages/settings/components";

const MANAGED_CHANNELS = ["email", "sms"];
const CHANNEL_META = {
    email: { label: "Email", icon: Mail },
    sms: { label: "SMS", icon: MessageSquareText },
};

export default function NotificationRules({
    modules = [],
    rules = {},
    channels = [],
    queueStatus = null,
    savingRuleKeys = [],
    onChange,
}) {
    const [activeModuleId, setActiveModuleId] = useState(modules[0]?.id || "");
    const activeModule = useMemo(
        () => modules.find((module) => module.id === activeModuleId) || modules[0],
        [activeModuleId, modules]
    );
    const [activeGroupId, setActiveGroupId] = useState(activeModule?.groups?.[0]?.id || "");

    useEffect(() => {
        if (!activeModule || activeModule.groups?.some((group) => group.id === activeGroupId))
            return;
        setActiveGroupId(activeModule.groups?.[0]?.id || "");
    }, [activeGroupId, activeModule]);

    if (!activeModule) {
        return (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
                <Bell className="mx-auto size-8 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                    No notification events registered
                </p>
                <p className="mt-1 text-xs text-slate-500">
                    Enabled modules will appear here when they register notification events.
                </p>
            </div>
        );
    }

    const activeGroup =
        activeModule.groups?.find((group) => group.id === activeGroupId) ||
        activeModule.groups?.[0];
    const configured = Object.fromEntries(
        channels.map((channel) => [channel.value, Boolean(channel.configured)])
    );
    const groupTabs = (activeModule.groups || []).map((group) => ({
        ...group,
        value: group.id,
        description: "",
    }));

    return (
        <div className="space-y-5">
            <QueueStatusNotice status={queueStatus} />

            {modules.length > 1 ? (
                <label className="block max-w-xs rounded-xl border border-cGray200 bg-white p-3 shadow-sm">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-cGray400">
                        Module
                    </span>
                    <select
                        value={activeModule.id}
                        onChange={(event) => {
                            const module = modules.find((item) => item.id === event.target.value);
                            setActiveModuleId(event.target.value);
                            setActiveGroupId(module?.groups?.[0]?.id || "");
                        }}
                        className="h-10 w-full rounded-md border border-cGray200 bg-white px-3 text-sm font-semibold text-cPageTitle outline-none focus:border-cPrimary500 focus:ring-2 focus:ring-cPrimary100"
                    >
                        {modules.map((module) => (
                            <option key={module.id} value={module.id}>
                                {module.label}
                            </option>
                        ))}
                    </select>
                </label>
            ) : null}

            <SettingsTabs
                items={groupTabs}
                value={activeGroupId}
                onValueChange={setActiveGroupId}
                orientation="vertical"
                className="lg:grid-cols-[210px_minmax(0,1fr)]"
            >
                <div className="min-w-0 rounded-lg border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-5 py-4">
                        <h4 className="font-semibold text-slate-950">
                            {activeGroup?.label} notifications
                        </h4>
                        {activeGroup?.description ? (
                            <p className="mt-1 text-sm text-slate-500">{activeGroup.description}</p>
                        ) : null}
                    </div>

                    {activeGroup?.sections?.map((section) => (
                        <RuleSection
                            key={section.label}
                            section={section}
                            moduleId={activeModule.id}
                            groupId={activeGroup.id}
                            rules={rules}
                            configured={configured}
                            savingRuleKeys={savingRuleKeys}
                            onChange={onChange}
                        />
                    ))}
                </div>
            </SettingsTabs>

            <ChannelNotice configured={configured} />
            <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900">
                <Info className="mt-0.5 size-5 shrink-0" />
                <p>
                    In-app bell alerts stay enabled for signed-in recipients. These switches control
                    the additional Email and SMS deliveries only.
                </p>
            </div>
        </div>
    );
}

export function QueueStatusNotice({ status }) {
    if (!status) return null;

    const workerRequired = Boolean(status.worker_required);
    const online = Number(status.online_workers || 0);
    const pending = Number(status.pending_jobs || 0);
    const healthy = status.health_status === "healthy";

    if (healthy) return null;

    const critical = workerRequired && online === 0 && pending > 0;
    const containerClass = critical ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50";
    const textClass = critical ? "text-red-950" : "text-amber-950";
    const title = !workerRequired
        ? "Notification delivery configuration needs attention"
        : online > 0
          ? "Notification queue needs attention"
          : pending > 0
            ? `Queue worker offline - ${pending} queue job${pending === 1 ? "" : "s"} waiting`
            : "Queue worker is not running";

    return (
        <div
            className={`flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center ${containerClass}`}
        >
            <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${textClass}`}>{title}</p>
                <p className={`mt-1 text-xs leading-5 ${textClass} opacity-80`}>
                    {status.health_message}
                </p>
            </div>
            <a
                href="/admin/settings?tab=queue&queueTab=setup"
                className={`inline-flex h-9 shrink-0 items-center justify-center rounded-md border bg-white px-3 text-xs font-semibold ${textClass}`}
            >
                Set up queue worker
            </a>
        </div>
    );
}

function RuleSection({ section, moduleId, groupId, rules, configured, savingRuleKeys, onChange }) {
    const teamSection =
        section.label.toLowerCase().includes("admin") ||
        section.label.toLowerCase().includes("staff");
    const Icon = teamSection ? UsersRound : UserRound;

    return (
        <section className="border-b border-slate-200 last:border-b-0">
            <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-white text-slate-600 ring-1 ring-slate-200">
                    <Icon className="size-4" />
                </span>
                <div>
                    <h5 className="text-sm font-semibold text-slate-950">{section.label}</h5>
                    {section.description ? (
                        <p className="mt-0.5 text-xs text-slate-500">{section.description}</p>
                    ) : null}
                </div>
            </div>
            <div className="divide-y divide-slate-100">
                {section.events?.map((event) => (
                    <div
                        key={event.id}
                        className="flex flex-col gap-4 px-5 py-4 transition hover:bg-slate-50/60 sm:flex-row sm:items-center"
                    >
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-900">{event.label}</p>
                            {event.description ? (
                                <p className="mt-1 text-xs leading-5 text-slate-500">
                                    {event.description}
                                </p>
                            ) : null}
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-3">
                            {MANAGED_CHANNELS.map((channel) => {
                                const checked = Boolean(
                                    rules?.[moduleId]?.[groupId]?.[event.id]?.[channel]
                                );
                                const channelMeta = CHANNEL_META[channel];
                                const ChannelIcon = channelMeta.icon;
                                const saving = savingRuleKeys.includes(
                                    `${moduleId}.${groupId}.${event.id}.${channel}`
                                );
                                return (
                                    <div
                                        key={channel}
                                        title={
                                            configured[channel]
                                                ? undefined
                                                : `${channel.toUpperCase()} starts sending after its account is configured.`
                                        }
                                        className={`inline-flex min-w-28 items-center justify-between gap-3 rounded-md border px-3 py-2 transition ${checked ? "border-emerald-200 bg-emerald-50/70" : "border-slate-200 bg-slate-50"}`}
                                    >
                                        <span
                                            className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase ${checked ? "text-emerald-700" : "text-slate-500"}`}
                                        >
                                            <ChannelIcon
                                                className={`size-3.5 ${checked ? "text-emerald-600" : "text-slate-400"}`}
                                            />
                                            {channelMeta.label}
                                        </span>
                                        <ToggleButton
                                            size="sm"
                                            isActive={checked}
                                            activeColor="green"
                                            inactiveColor="gray"
                                            activeIcon={<Bell />}
                                            inactiveIcon={<BellOff />}
                                            tooltip={false}
                                            disabled={saving}
                                            title={`${event.label} ${channelMeta.label}`}
                                            onClick={(value) =>
                                                onChange(
                                                    moduleId,
                                                    groupId,
                                                    event.id,
                                                    channel,
                                                    value
                                                )
                                            }
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

function ChannelNotice({ configured }) {
    const missing = MANAGED_CHANNELS.filter((channel) => !configured[channel]).map((channel) =>
        channel.toUpperCase()
    );
    if (!missing.length) return null;

    return (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-amber-700" />
            <div>
                <p className="text-sm font-semibold text-amber-950">
                    {missing.join(" and ")} not configured
                </p>
                <p className="mt-1 text-xs leading-5 text-amber-800">
                    You can prepare the rules now. Delivery starts automatically after adding an
                    active channel account.
                </p>
            </div>
        </div>
    );
}
