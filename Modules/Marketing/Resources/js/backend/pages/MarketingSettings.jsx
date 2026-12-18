import { useEffect, useState } from "react";
import {
    CalendarClock,
    CheckCircle2,
    Eye,
    ExternalLink,
    Link2,
    Mail,
    MailMinus,
    MessageCircle,
    Save,
    Server,
    Settings,
    TriangleAlert,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ToggleButton } from "@backend/components/input/toggle";
import { toastNotify } from "@backend/utils/toast";
import { Field, fieldClass, LoadingBlock, PageHeader } from "../components/MarketingComponents";
import SendingScheduleFields from "../components/SendingScheduleFields";
import { marketingSettingsService } from "../services/marketingSettingsService";

export default function MarketingSettings() {
    const can = useCan();
    const canEditSettings = can("marketing-settings-edit");
    const [settings, setSettings] = useState(null);
    const [readiness, setReadiness] = useState(null);
    const [saving, setSaving] = useState(false);
    const [activeTab, setActiveTab] = useState("setup");

    useEffect(() => {
        marketingSettingsService
            .show()
            .then((response) => {
                setSettings(response.data?.data?.settings || {});
                setReadiness(response.data?.data?.readiness || null);
            })
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Failed to load settings")
            );
    }, []);

    if (!settings) {
        return (
            <div className="p-4 md:p-6">
                <LoadingBlock />
            </div>
        );
    }

    const set = (group, key, value) =>
        setSettings((current) => ({
            ...current,
            [group]: { ...current[group], [key]: value },
        }));

    const save = async () => {
        if (!canEditSettings) return;
        setSaving(true);
        try {
            const response = await marketingSettingsService.update(settings);
            setSettings(response.data?.data?.settings || settings);
            toastNotify.success("Marketing settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to save settings");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <PageHeader
                title="Marketing Settings"
                description="Safe defaults reduce mistakes and keep recipient communication respectful."
                icon={Settings}
            />

            <div className="mx-auto w-full max-w-7xl">
                <SettingsTabs activeTab={activeTab} onChange={setActiveTab} />
            </div>

            {activeTab === "setup" ? (
                <div className="mx-auto w-full max-w-7xl">
                    <CampaignSetup readiness={readiness} />
                </div>
            ) : null}

            {activeTab === "sending" ? (
                <div className="mx-auto w-full max-w-5xl">
                    <Card
                        title="Campaign sending rules"
                        description="Choose which days and hours campaigns can send, and limit how many campaigns each customer can receive."
                    >
                        <div className="w-full max-w-sm">
                            <Field label="Daily campaigns per customer">
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    className={fieldClass}
                                    value={settings.sending.daily_frequency_limit}
                                    onChange={(event) =>
                                        set(
                                            "sending",
                                            "daily_frequency_limit",
                                            Number(event.target.value)
                                        )
                                    }
                                />
                                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                                    After a customer or lead reaches this limit, additional
                                    campaigns wait until the next day.
                                </p>
                            </Field>
                        </div>

                        <SendingScheduleFields
                            value={settings.sending}
                            onChange={(key, value) => set("sending", key, value)}
                        />
                    </Card>
                </div>
            ) : null}

            {activeTab === "unsubscribe" ? (
                <div className="mx-auto w-full max-w-5xl space-y-4">
                    <Card
                        title="Campaign tracking"
                        description="Choose the tracking options selected automatically for new campaigns."
                    >
                        <TrackingPreset
                            title="Track email opens for new campaigns"
                            description="New email campaigns will count opens by default. You can change this for each campaign."
                            icon={Eye}
                            active={Boolean(settings.tracking?.email_opens_enabled)}
                            onChange={(active) => set("tracking", "email_opens_enabled", active)}
                            badge="Email only"
                        />
                        <TrackingPreset
                            title="Track link clicks for new campaigns"
                            description="New campaigns will count tracked link clicks by default. You can change this for each campaign."
                            icon={Link2}
                            active={Boolean(settings.tracking?.link_clicks_enabled)}
                            onChange={(active) => set("tracking", "link_clicks_enabled", active)}
                            badge="All channels"
                        />
                    </Card>
                    <Card
                        title="Email unsubscribe link"
                        description="Set the unsubscribe option used when creating a new email campaign."
                    >
                        <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(settings.email?.unsubscribe_enabled)}
                            onClick={() =>
                                set(
                                    "email",
                                    "unsubscribe_enabled",
                                    !settings.email?.unsubscribe_enabled
                                )
                            }
                            className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-left transition hover:border-slate-300 hover:bg-white"
                        >
                            <span className="flex min-w-0 items-start gap-3">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                                    <MailMinus className="size-4" />
                                </span>
                                <span className="min-w-0">
                                    <span className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold text-slate-800">
                                            Add unsubscribe link to new campaigns
                                        </span>
                                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
                                            Email only
                                        </span>
                                    </span>
                                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                                        When enabled, new email campaigns include an unsubscribe
                                        link by default. You can change it for each campaign.
                                    </span>
                                </span>
                            </span>
                            <ToggleButton
                                isActive={Boolean(settings.email?.unsubscribe_enabled)}
                                onClick={(active) => set("email", "unsubscribe_enabled", active)}
                                tooltip={false}
                            />
                        </button>
                        {settings.email?.unsubscribe_enabled ? (
                            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                                <div>
                                    <p className="text-sm font-semibold text-slate-800">
                                        Unsubscribe content
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">
                                        This content appears at the bottom of campaign emails.
                                    </p>
                                </div>
                                <Field label="Unsubscribe message">
                                    <input
                                        className={fieldClass}
                                        maxLength={200}
                                        value={settings.email?.unsubscribe_message || ""}
                                        onChange={(event) =>
                                            set("email", "unsubscribe_message", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field
                                    label="Unsubscribe link text"
                                    hint="The secure unsubscribe destination is added automatically."
                                >
                                    <input
                                        className={fieldClass}
                                        maxLength={60}
                                        value={settings.email?.unsubscribe_link_label || ""}
                                        onChange={(event) =>
                                            set(
                                                "email",
                                                "unsubscribe_link_label",
                                                event.target.value
                                            )
                                        }
                                    />
                                </Field>
                            </div>
                        ) : null}
                    </Card>
                </div>
            ) : null}

            {activeTab !== "setup" ? (
                <div className="mx-auto flex w-full max-w-5xl justify-end rounded-xl border bg-white p-4">
                    {canEditSettings ? <Button disabled={saving} onClick={save}>
                        <Save />
                        {saving ? "Saving..." : "Save settings"}
                    </Button> : null}
                </div>
            ) : null}
        </div>
    );
}

const settingsTabs = [
    {
        key: "setup",
        label: "Campaign setup",
        description: "Senders and background processing",
        icon: Settings,
    },
    {
        key: "sending",
        label: "Campaign sending rules",
        description: "Sending days, hours and customer limits",
        icon: CalendarClock,
    },
    {
        key: "unsubscribe",
        label: "Tracking & unsubscribe",
        description: "Campaign tracking and email footer",
        icon: Mail,
    },
];

function SettingsTabs({ activeTab, onChange }) {
    return (
        <nav
            aria-label="Marketing settings sections"
            className="grid gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm md:grid-cols-3"
        >
            {settingsTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;

                return (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => onChange(tab.key)}
                        className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition ${active ? "border-violet-200 bg-violet-50 text-violet-800 shadow-sm" : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50"}`}
                    >
                        <span
                            className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${active ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"}`}
                        >
                            <Icon className="size-4" />
                        </span>
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">{tab.label}</span>
                            <span className="mt-0.5 block truncate text-xs text-slate-500">
                                {tab.description}
                            </span>
                        </span>
                    </button>
                );
            })}
        </nav>
    );
}

function TrackingPreset({ title, description, icon: Icon, active, onChange, badge }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={active}
            onClick={() => onChange(!active)}
            className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-left transition hover:border-slate-300 hover:bg-white"
        >
            <span className="flex min-w-0 items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                    <Icon className="size-4" />
                </span>
                <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-800">{title}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
                            {badge}
                        </span>
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-500">
                        {description}
                    </span>
                </span>
            </span>
            <ToggleButton isActive={active} onClick={onChange} tooltip={false} />
        </button>
    );
}

const senderSetupItems = [
    {
        key: "email",
        title: "Email sender",
        description: "Configure this only when you want to send email campaigns.",
        icon: Mail,
        href: "/admin/settings?tab=communication&channel=email",
        action: "Manage email",
    },
    {
        key: "sms",
        title: "SMS sender",
        description: "Configure this only when you want to send SMS campaigns.",
        icon: MessageCircle,
        href: "/admin/settings?tab=communication&channel=sms",
        action: "Set up SMS",
    },
    {
        key: "whatsapp",
        title: "WhatsApp sender",
        description: "Configure this only when you want to send WhatsApp campaigns.",
        icon: MessageCircle,
        href: "/admin/settings?tab=communication&channel=whatsapp",
        action: "Set up WhatsApp",
    },
];

const processingSetupItems = [
    {
        key: "queue",
        title: "Queue worker",
        description: "Required to process campaign recipients in the background.",
        icon: Server,
        href: "/admin/queue?tab=setup",
        action: "Set up worker",
    },
    {
        key: "scheduler",
        title: "Scheduler",
        description: "Required only when a campaign is scheduled to start later.",
        icon: CalendarClock,
        href: "/admin/settings?tab=scheduler",
        action: "Set up scheduler",
    },
];

function CampaignSetup({ readiness }) {
    if (!readiness) return null;

    const configuredChannelCount = senderSetupItems.filter(
        (item) => readiness.channels?.[item.key]?.configured
    ).length;

    return (
        <Card
            title="Campaign setup"
            description="Set up at least one message sender, then connect the services that process campaigns."
        >
            <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(340px,2fr)]">
                <ReadinessGroup
                    title="Message senders"
                    description="Set up only the channels your business plans to use."
                    status={
                        configuredChannelCount
                            ? `${configuredChannelCount} of ${senderSetupItems.length} ready`
                            : "No sender ready"
                    }
                    ready={configuredChannelCount > 0}
                >
                    <div className="space-y-2">
                        {senderSetupItems.map((item) => (
                            <ReadinessSettingRow
                                key={item.key}
                                item={item}
                                ready={Boolean(readiness.channels?.[item.key]?.configured)}
                                message={
                                    readiness.channels?.[item.key]?.configured
                                        ? "An active sender is configured."
                                        : item.description
                                }
                                optional
                            />
                        ))}
                    </div>
                </ReadinessGroup>

                <ReadinessGroup
                    title="Campaign processing"
                    description="These services send messages in the background and start scheduled campaigns."
                >
                    <div className="space-y-2">
                        {processingSetupItems.map((item) => (
                            <ReadinessSettingRow
                                key={item.key}
                                item={item}
                                ready={Boolean(readiness[item.key]?.ready)}
                                message={readiness[item.key]?.message || item.description}
                            />
                        ))}
                    </div>
                </ReadinessGroup>
            </div>
        </Card>
    );
}

function ReadinessGroup({ title, description, status, ready, children }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                    <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">{description}</p>
                </div>
                {status ? (
                    <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${ready ? "bg-emerald-100 text-emerald-700" : "bg-violet-100 text-violet-700"}`}
                    >
                        {status}
                    </span>
                ) : null}
            </div>
            {children}
        </section>
    );
}

function ReadinessSettingRow({ item, ready, message, optional = false }) {
    const Icon = item.icon;

    return (
        <div
            className={`flex flex-col gap-3 rounded-xl border bg-white p-3.5 sm:flex-row sm:items-center ${ready ? "border-emerald-200" : optional ? "border-slate-200" : "border-amber-200"}`}
        >
            <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${ready ? "bg-emerald-100 text-emerald-700" : optional ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-700"}`}
            >
                <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                    <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${ready ? "bg-emerald-100 text-emerald-700" : optional ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-800"}`}
                    >
                        {ready ? (
                            <CheckCircle2 className="size-3" />
                        ) : optional ? null : (
                            <TriangleAlert className="size-3" />
                        )}
                        {ready ? "Ready" : optional ? "Not set up" : "Setup required"}
                    </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-600">{message}</p>
            </div>
            <Link
                to={item.href}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-violet-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-900"
            >
                {item.action}
                <ExternalLink className="size-3" />
            </Link>
        </div>
    );
}

function Card({ title, description, children }) {
    return (
        <section className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
            <div>
                <h2 className="font-semibold text-slate-900">{title}</h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
            </div>
            {children}
        </section>
    );
}
