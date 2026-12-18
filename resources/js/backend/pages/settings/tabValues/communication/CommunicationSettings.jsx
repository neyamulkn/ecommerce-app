import { FileText, Mail, MessageCircle, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import api from "@backend/api/axios";
import { SettingsTabs } from "@backend/pages/settings/components";
import { toastNotify } from "@backend/utils/toast";

import CommunicationAccounts from "./CommunicationAccounts";
import EmailTemplates from "./EmailTemplates";
import MessageRules from "./MessageRules";
import NotificationRules, { QueueStatusNotice } from "./NotificationRules";

const NOTIFICATION_TABS = [
    {
        value: "rules",
        label: "Notification Rules",
        description: "Choose when updates are sent",
        icon: SlidersHorizontal,
    },
    {
        value: "templates",
        label: "Email Templates",
        description: "Edit message content and design",
        icon: FileText,
    },
];

const CHANNEL_TABS = [
    { value: "email", label: "Email", icon: Mail },
    { value: "whatsapp", label: "WhatsApp", icon: MessageCircle },
    { value: "sms", label: "SMS", icon: MessageCircle },
];

const DEFAULT_SETTINGS = {
    channels: [],
    event_modules: [],
    event_rules: {},
    delivery_queue: null,
};
function accountItems(response) {
    const payload = response.data?.data;
    if (Array.isArray(payload)) return payload;
    return Array.isArray(payload?.data) ? payload.data : [];
}

export default function CommunicationSettings({ area = "communication" }) {
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedTab = searchParams.get("channel");
    const notificationsArea = area === "notifications";
    const [settings, setSettings] = useState(DEFAULT_SETTINGS);
    const [activeSection, setActiveSection] = useState(() =>
        notificationsArea && requestedTab === "templates"
            ? "templates"
            : notificationsArea
              ? "rules"
              : "channels"
    );
    const [activeChannel, setActiveChannel] = useState(() =>
        CHANNEL_TABS.some((tab) => tab.value === requestedTab) ? requestedTab : "email"
    );
    const [loading, setLoading] = useState(true);
    const [savingRuleKeys, setSavingRuleKeys] = useState([]);
    const pendingRuleKeys = useRef(new Set());
    const ruleSaveQueue = useRef(Promise.resolve());
    const [communicationAccounts, setCommunicationAccounts] = useState([]);
    // The email template to open in Email Templates (from the URL, or a message's "Edit email").
    const [emailTemplateId, setEmailTemplateId] = useState(() => searchParams.get("template"));

    const load = useCallback(async () => {
        setLoading(true);

        try {
            const [response, accountResponse] = await Promise.all([
                api.get("/settings/notifications"),
                api.get("/settings/communication-accounts"),
            ]);
            const next = mergeSettings(response.data?.data || {});
            setSettings(next);
            setCommunicationAccounts(accountItems(accountResponse));
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Failed to load communication settings."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    const refreshAccounts = useCallback(async () => {
        const response = await api.get("/settings/communication-accounts");
        setCommunicationAccounts(accountItems(response));
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (notificationsArea) {
            setActiveSection(requestedTab === "templates" ? "templates" : "rules");
            return;
        }

        if (CHANNEL_TABS.some((tab) => tab.value === requestedTab)) {
            setActiveChannel(requestedTab);
        }
        setActiveSection("channels");
    }, [notificationsArea, requestedTab]);

    const updateUrlTab = (tab, mainTab = notificationsArea ? "notifications" : "communication") => {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set("tab", mainTab);
        nextParams.set("channel", tab);
        setSearchParams(nextParams, { replace: true });
    };

    const selectPrimaryTab = (tab) => {
        setActiveSection(tab);
        updateUrlTab(tab);
    };

    // "Edit email" on a message in Notification Rules opens its template in Email Templates.
    const openEmailTemplate = (templateId) => {
        // Set before switching tabs: the editor reads it when it opens, before the URL change lands.
        setEmailTemplateId(String(templateId));
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set("tab", "notifications");
        nextParams.set("channel", "templates");
        nextParams.set("template", String(templateId));
        setSearchParams(nextParams);
        setActiveSection("templates");
    };

    const selectChannelTab = (tab) => {
        setActiveChannel(tab);
        updateUrlTab(tab);
    };

    const updateRule = (module, group, event, channel, value) => {
        const path = `event_rules.${module}.${group}.${event}.${channel}`;
        const ruleKey = `${module}.${group}.${event}.${channel}`;
        if (pendingRuleKeys.current.has(ruleKey)) return;

        const previousValue = Boolean(getByPath(settings, path));
        setSettings((current) => setByPath(current, path, value));
        pendingRuleKeys.current.add(ruleKey);
        setSavingRuleKeys([...pendingRuleKeys.current]);

        ruleSaveQueue.current = ruleSaveQueue.current
            .catch(() => undefined)
            .then(async () => {
                try {
                    await api.patch("/settings/notifications/rules", {
                        module,
                        group,
                        event,
                        channel,
                        enabled: value,
                    });
                } catch (error) {
                    setSettings((current) => setByPath(current, path, previousValue));
                    toastNotify.error(
                        error.response?.data?.message || "Failed to update notification rule."
                    );
                } finally {
                    pendingRuleKeys.current.delete(ruleKey);
                    setSavingRuleKeys([...pendingRuleKeys.current]);
                }
            });
    };

    if (loading) {
        return (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Loading communication settings...
            </div>
        );
    }

    const content = (
        <main className="min-w-0 space-y-5">
            {activeSection === "channels" ? (
                <>
                    <div className="grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start">
                        <nav className="rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
                            <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                                Delivery channels
                            </p>
                            <div className="space-y-1">
                                {CHANNEL_TABS.map((tab) => {
                                    const Icon = tab.icon;
                                    const active = activeChannel === tab.value;
                                    const configuredChannel = settings.channels?.find(
                                        (channel) => channel.value === tab.value
                                    );
                                    const ready =
                                        communicationAccounts.some(
                                            (account) =>
                                                account.channel === tab.value &&
                                                account.is_active &&
                                                account.health_status !== "failed"
                                        ) || Boolean(configuredChannel?.configured);

                                    return (
                                        <button
                                            key={tab.value}
                                            type="button"
                                            title={`Configure ${tab.label}: ${ready ? "Ready" : "Not configured"}`}
                                            onClick={() => selectChannelTab(tab.value)}
                                            className={`flex min-h-14 w-full items-start gap-2 rounded-md px-3 py-2.5 text-left text-sm font-medium transition ${active ? "bg-slate-950 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"}`}
                                        >
                                            <Icon
                                                className={`mt-0.5 size-4 shrink-0 ${active ? "text-white" : "text-slate-400"}`}
                                            />
                                            <span className="min-w-0 flex-1">
                                                <span className="block">{tab.label}</span>
                                                <span
                                                    className={`mt-0.5 flex items-center gap-1 text-[10px] font-normal ${active ? "text-white/80" : ready ? "text-emerald-700" : "text-slate-400"}`}
                                                >
                                                    <span
                                                        className={`size-1.5 rounded-full ${ready ? "bg-emerald-400" : "bg-slate-300"}`}
                                                    />
                                                    {ready ? "Ready" : "Not configured"}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </nav>

                        <div className="min-w-0 space-y-4">
                            {activeChannel === "email" ? (
                                <AccountSettings
                                    channel="email"
                                    accounts={communicationAccounts}
                                    fallbackConfigured={Boolean(
                                        settings.channels?.find(
                                            (channel) => channel.value === "email"
                                        )?.fallback_configured
                                    )}
                                    refresh={refreshAccounts}
                                />
                            ) : null}
                            {activeChannel === "whatsapp" ? (
                                <AccountSettings
                                    channel="whatsapp"
                                    accounts={communicationAccounts}
                                    refresh={refreshAccounts}
                                />
                            ) : null}
                            {activeChannel === "sms" ? (
                                <AccountSettings
                                    channel="sms"
                                    accounts={communicationAccounts}
                                    refresh={refreshAccounts}
                                />
                            ) : null}
                        </div>
                    </div>
                </>
            ) : null}

            {activeSection === "rules" ? (
                <>
                    <QueueStatusNotice status={settings.delivery_queue} />
                    <MessageRules
                        hasOtherRules={settings.event_modules.length > 0}
                        onEditEmail={openEmailTemplate}
                    />
                    {/* Events registered through config (the Ecommerce package), switched per event. */}
                    {settings.event_modules.length > 0 ? (
                        <NotificationRules
                            modules={settings.event_modules}
                            rules={settings.event_rules}
                            channels={settings.channels}
                            savingRuleKeys={savingRuleKeys}
                            onChange={updateRule}
                        />
                    ) : null}
                </>
            ) : null}

            {activeSection === "templates" ? (
                <EmailTemplates
                    key={emailTemplateId || "list"}
                    initialTemplateId={emailTemplateId}
                />
            ) : null}
        </main>
    );

    return (
        <div className="space-y-5">
            {notificationsArea ? (
                <SettingsTabs
                    items={NOTIFICATION_TABS}
                    value={activeSection}
                    onValueChange={selectPrimaryTab}
                >
                    {content}
                </SettingsTabs>
            ) : (
                content
            )}
        </div>
    );
}

function AccountSettings({ channel, accounts, refresh, fallbackConfigured = false }) {
    return (
        <CommunicationAccounts
            channel={channel}
            accounts={accounts.filter((account) => account.channel === channel)}
            fallbackConfigured={fallbackConfigured}
            refresh={refresh}
        />
    );
}

function mergeSettings(settings) {
    return {
        ...DEFAULT_SETTINGS,
        ...settings,
        channels: settings.channels || [],
        event_modules: settings.event_modules || [],
        event_rules: settings.event_rules || {},
        delivery_queue: settings.delivery_queue || null,
    };
}

function setByPath(source, path, value) {
    const next = JSON.parse(JSON.stringify(source || {}));
    const parts = path.split(".");
    let cursor = next;

    parts.forEach((part, index) => {
        if (index === parts.length - 1) {
            cursor[part] = value;
            return;
        }

        cursor[part] = cursor[part] || {};
        cursor = cursor[part];
    });

    return next;
}
function getByPath(source, path) {
    return path.split(".").reduce((current, part) => current?.[part], source);
}
