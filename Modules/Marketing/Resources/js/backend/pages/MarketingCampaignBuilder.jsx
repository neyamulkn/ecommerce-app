import { useEffect, useMemo, useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    CalendarClock,
    Check,
    CheckCircle2,
    CircleAlert,
    Eye,
    Link2,
    Mail,
    Megaphone,
    MessageCircle,
    MessageSquare,
    PencilLine,
    Plus,
    Save,
    Send,
    Sparkles,
    Users,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@backend/components/ui/alert-dialog";
import DateTimeInput from "@backend/components/input/DateTimeInput";
import { ToggleButton } from "@backend/components/input/toggle";
import MiniTextEditor from "@backend/components/text-editor/MiniTextEditor";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import {
    formatDateTime,
    getAdminDateTimeSettings,
    getDateTimeInputValue,
} from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";
import AudienceActionsMenu from "../components/AudienceActionsMenu";
import AudienceBuilderDialog, {
    AudienceSourceTabs,
    audienceSourceKey,
} from "../components/AudienceBuilderDialog";
import { Field, fieldClass, LoadingBlock, textareaClass } from "../components/MarketingComponents";
import SendingScheduleFields from "../components/SendingScheduleFields";
import { marketingService } from "../services/marketingService";
import { trackableLinks } from "../utils/campaignLinks";

function templateVariableCount(template) {
    const pattern = template?.parameter_format === "named"
        ? /\{\{([a-z][a-z0-9_]*)\}\}/g
        : /\{\{(\d+)\}\}/g;

    return new Set(Array.from(String(template?.body || "").matchAll(pattern), (match) => match[1])).size;
}
const objectives = {
    promotion: {
        label: "Promote an offer",
        description: "Prepare promotional messages and recommend an active offer.",
        result: "We will prepare offer-focused content and help you choose a promotion and relevant audience.",
        subject: "A special offer for you",
        content:
            "Hi {{customer_name}}, explore our latest offer and plan your next journey with us.",
        sms: "Hi {{customer_name}}, our latest offer is ready for you. Contact us to learn more. Reply STOP to opt out.",
    },
    announcement: {
        label: "Share an announcement",
        description: "Prepare a service, product or company update.",
        result: "We will prepare a clear update without promotion-specific wording.",
        subject: "An important update",
        content: "Hi {{customer_name}}, we have an important update to share with you.",
        sms: "Hi {{customer_name}}, we have an important update to share with you. Reply STOP to opt out.",
    },
    re_engagement: {
        label: "Bring customers back",
        description: "Recommend inactive customers and re-engagement content.",
        result: "We will prepare a welcome-back message and guide you to choose an inactive-customer audience next.",
        subject: "We miss you",
        content:
            "Hi {{customer_name}}, it has been a while. Discover something new for your next journey.",
        sms: "Hi {{customer_name}}, we miss you. Discover something new for your next journey. Reply STOP to opt out.",
    },
    newsletter: {
        label: "Send a newsletter",
        description: "Prepare an email-first update with optional short teasers.",
        result: "We will prepare newsletter content for Email and shorter versions for SMS or WhatsApp.",
        subject: "New arrivals picked for you",
        content: "Hi {{customer_name}}, here are this month's new arrivals and offers.",
        sms: "Hi {{customer_name}}, new arrivals and offers are waiting for you. Reply STOP to opt out.",
    },
    reminder: {
        label: "Send a reminder",
        description: "Prepare a time-sensitive message and delivery schedule.",
        result: "We will prepare reminder content and guide you to choose the best delivery time.",
        subject: "A quick reminder",
        content: "Hi {{customer_name}}, this is a friendly reminder from our team.",
        sms: "Hi {{customer_name}}, this is a friendly reminder from our team. Reply STOP to opt out.",
    },
    custom: {
        label: "Custom campaign",
        description: "Start with a blank message and build the campaign your way.",
        result: "We will leave the content blank so you can define the message, audience, channels and delivery.",
        subject: "",
        content: "",
        sms: "",
        icon: PencilLine,
    },
};
const channelMeta = {
    email: { icon: Mail, label: "Email", hint: "Best for rich content and detailed offers" },
    sms: { icon: MessageSquare, label: "SMS", hint: "Best for short, urgent updates" },
    whatsapp: {
        icon: MessageCircle,
        label: "WhatsApp",
        hint: "Best for direct customer engagement",
    },
};
const steps = [
    { label: "Type", icon: Megaphone },
    { label: "Audience", icon: Users },
    { label: "Message", icon: Mail },
    { label: "Schedule", icon: CalendarClock },
    { label: "Review", icon: CheckCircle2 },
];

function messageFor(channel, objective) {
    const preset = objectives[objective];
    if (!preset) return "";
    if (objective === "custom") return "";
    if (channel === "sms") return preset.sms;
    if (channel === "whatsapp")
        return `Hi {{customer_name}},\n\n${preset.content}\n\nReply here if you need help.`;
    return preset.content;
}

function hasMessageContent(content) {
    return String(content || "")
        .replace(/<[^>]*>/g, "")
        .replace(/&nbsp;|&#160;/gi, " ")
        .trim().length > 0;
}

const previewCustomerName = "Neyamul kobir";

function previewContent(value) {
    return String(value || "").replaceAll("{{customer_name}}", previewCustomerName);
}

function sampleTrackedLink(index = 0) {
    const origin = typeof window === "undefined" ? "https://yourdomain.com" : window.location.origin;
    const tokens = ["Ab3dE7kLm2", "Qr8sT4vWx9", "Mn6pL2cDf5"];

    return `${origin}/t/${tokens[index % tokens.length]}`;
}

function textMessagePreview(channel) {
    const content = previewContent(channel?.content);

    if (channel?.configuration?.track_clicks === false) {
        return content;
    }

    let linkIndex = 0;

    return content.replace(/https?:\/\/[^\s<>]+/gi, (match) => {
        const original = match.replace(/[.,!?;:)]*$/, "");
        const suffix = match.slice(original.length);
        const tracked = sampleTrackedLink(linkIndex);
        linkIndex += 1;

        return tracked + suffix;
    });
}

function escapePreviewHtml(value) {
    return String(value || "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function emailPreviewDocument(channel) {
    const unsubscribeEnabled = Boolean(channel?.configuration?.unsubscribe_enabled);
    const unsubscribeMessage =
        channel?.configuration?.unsubscribe_message ||
        "You are receiving this marketing email from our business.";
    const unsubscribeLinkLabel =
        channel?.configuration?.unsubscribe_link_label || "Unsubscribe";
    const footer = unsubscribeEnabled
        ? `<div class="unsubscribe-footer">${escapePreviewHtml(unsubscribeMessage)} <span>${escapePreviewHtml(unsubscribeLinkLabel)}</span></div>`
        : "";

    return `<!doctype html><html><head><meta charset="utf-8"><style>
        *{box-sizing:border-box}body{margin:0;padding:24px;background:#fff;color:#1e293b;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;overflow-wrap:anywhere}
        img{max-width:100%;height:auto}a{color:#2563eb;pointer-events:none}.unsubscribe-footer{margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;line-height:18px;text-align:center}.unsubscribe-footer span{color:#475569;text-decoration:underline}
    </style></head><body>${previewContent(channel?.content)}${footer}</body></html>`;
}

function scheduleFromSafeguards(safeguards = {}) {
    return {
        operating_days: safeguards.operating_days || [1, 2, 3, 4, 5, 6, 7],
        sending_hours_enabled: safeguards.sending_hours_enabled ?? true,
        sending_hours_start: safeguards.sending_hours_start || "09:00",
        sending_hours_end: safeguards.sending_hours_end || "21:00",
    };
}

function channelConfiguration(channel, configuration = {}, campaignDefaults = {}) {
    return {
        ...configuration,
        track_clicks:
            configuration.track_clicks ??
            campaignDefaults.tracking?.link_clicks_enabled ??
            true,
        ...(channel === "email"
            ? {
                  track_opens:
                      configuration.track_opens ??
                      campaignDefaults.tracking?.email_opens_enabled ??
                      true,
                  unsubscribe_enabled:
                      configuration.unsubscribe_enabled ??
                      Boolean(campaignDefaults.email?.unsubscribe_enabled),
                  unsubscribe_message:
                      configuration.unsubscribe_message ??
                      campaignDefaults.email?.unsubscribe_message ??
                      "",
                  unsubscribe_link_label:
                      configuration.unsubscribe_link_label ??
                      campaignDefaults.email?.unsubscribe_link_label ??
                      "",
              }
            : {}),
    };
}

function blankForm() {
    return {
        name: "",
        objective: "",
        audience_id: "",
        start_mode: "asap",
        scheduled_at: "",
        daily_recipient_limit: null,
        hourly_recipient_limit: null,
        sending_schedule: scheduleFromSafeguards(),
        tracking: { sender_accounts: {} },
        channels: [],
    };
}

export default function MarketingCampaignBuilder() {
    const can = useCan();
    const navigate = useNavigate();
    const { campaignId } = useParams();
    const scheduleTimezone = getAdminDateTimeSettings().timezone;
    const [form, setForm] = useState(blankForm());
    const [audiences, setAudiences] = useState([]);
    const [meta, setMeta] = useState({
        channels: [],
        safeguards: {},
        campaign_defaults: {},
        sender_accounts: [],
        provider_templates: [],
        audience_sources: [],
    });
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [pendingObjective, setPendingObjective] = useState("");

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const requests = [
                    marketingService.audiences({ per_page: 100 }),
                    marketingService.campaignMeta(),
                ];
                if (campaignId) requests.push(marketingService.campaign(campaignId));
                const [audienceResponse, metaResponse, campaignResponse] =
                    await Promise.all(requests);
                setAudiences(audienceResponse.data?.data?.items || []);
                const loadedMeta =
                    metaResponse.data?.data || {
                        channels: [],
                        safeguards: {},
                        campaign_defaults: {},
                        sender_accounts: [],
                        provider_templates: [],
                        audience_sources: [],
                    };
                setMeta(loadedMeta);
                if (campaignResponse) {
                    const campaign = campaignResponse.data?.data;
                    setForm({
                        name: campaign.name,
                        objective: campaign.objective,
                        audience_id: String(campaign.audience_id || ""),
                        start_mode: campaign.scheduled_at ? "scheduled" : "asap",
                        scheduled_at: campaign.scheduled_at
                            ? getDateTimeInputValue(campaign.scheduled_at, scheduleTimezone)
                            : "",
                        daily_recipient_limit: campaign.daily_recipient_limit,
                        hourly_recipient_limit: campaign.hourly_recipient_limit,
                        sending_schedule: campaign.sending_schedule,
                        tracking: {
                            sender_accounts: {},
                            ...(campaign.tracking || {}),
                        },
                        channels: (campaign.channels || []).slice(0, 1).map(
                            ({ channel, subject, content, template_key, configuration }) => ({
                                channel,
                                subject: subject || "",
                                content,
                                template_key,
                                configuration: channelConfiguration(
                                    channel,
                                    configuration || {},
                                ),
                            })
                        ),
                    });
                } else {
                    setForm((current) => ({
                        ...current,
                        sending_schedule: scheduleFromSafeguards(loadedMeta.safeguards),
                    }));
                }
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Unable to load campaign setup");
                navigate("/admin/marketing/campaigns");
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [campaignId, navigate]);

    const selectedAudience = useMemo(
        () => audiences.find((item) => String(item.id) === String(form.audience_id)),
        [audiences, form.audience_id]
    );
    const readiness = useMemo(
        () => Object.fromEntries((meta.channels || []).map((item) => [item.channel, item])),
        [meta.channels]
    );
    const missing = useMemo(() => {
        const items = [];
        if (!form.name.trim()) items.push("Campaign name");
        if (!form.audience_id) items.push("Audience");
        if (form.channels.length !== 1) items.push("Channel");
        form.channels.forEach((channel) => {
            if (!hasMessageContent(channel.content))
                items.push(`${channelMeta[channel.channel]?.label || channel.channel} message`);
            if (channel.channel === "whatsapp" && !channel.template_key?.trim())
                items.push("WhatsApp approved template name");
            if (channel.channel === "email" && !channel.subject?.trim())
                items.push("Email subject");
        });
        if (form.start_mode === "scheduled" && !form.scheduled_at)
            items.push("Campaign start date and time");
        return [...new Set(items)];
    }, [form]);
    const draftMissing = missing;

    const patch = (values) => setForm((current) => ({ ...current, ...values }));
    const applyObjective = (objective) =>
        setForm((current) => ({
            ...current,
            objective,
            channels: (current.channels.length ? current.channels : [{ channel: "email" }]).map(
                (item) => ({
                    ...item,
                    subject: objectives[objective].subject,
                    content: messageFor(item.channel, objective),
                    configuration: channelConfiguration(
                        item.channel,
                        item.configuration || {},
                        meta.campaign_defaults,
                    ),
                })
            ),
        }));
    const hasCustomizedMessages = () =>
        Boolean(form.objective) &&
        form.channels.some(
            (item) =>
                item.content !== messageFor(item.channel, form.objective) ||
                (item.channel === "email" && item.subject !== objectives[form.objective]?.subject)
        );
    const chooseObjective = (objective) => {
        if (objective === form.objective) return;
        if (hasCustomizedMessages()) {
            setPendingObjective(objective);
            return;
        }
        applyObjective(objective);
    };
    const selectChannel = (channel) =>
        setForm((current) => {
            const senderAccount = current.tracking.sender_accounts?.[channel];

            return {
                ...current,
                tracking: {
                    ...current.tracking,
                    sender_accounts: senderAccount ? { [channel]: senderAccount } : {},
                },
                channels: [
                    current.channels.find((item) => item.channel === channel) || {
                        channel,
                        subject: objectives[current.objective].subject,
                        content: messageFor(channel, current.objective),
                        configuration: channelConfiguration(
                            channel,
                            {},
                            meta.campaign_defaults,
                        ),
                    },
                ],
            };
        });
    const updateChannel = (channel, key, value) =>
        setForm((current) => ({
            ...current,
            channels: current.channels.map((item) =>
                item.channel === channel ? { ...item, [key]: value } : item
            ),
        }));
    const stepReady = () => {
        if (step === 1) return Boolean(form.name.trim() && form.objective);
        if (step === 2) return Boolean(form.audience_id);
        if (step === 3)
            return (
                form.channels.length === 1 &&
                form.channels.every(
                    (channel) =>
                        hasMessageContent(channel.content) &&
                        (channel.channel !== "email" || channel.subject?.trim()) &&
                        (channel.channel !== "whatsapp" || channel.template_key?.trim())
                )
            );
        if (step === 4)
            return form.start_mode !== "scheduled" || Boolean(form.scheduled_at);
        return true;
    };

    const save = async (launch) => {
        const blocking = launch ? missing : draftMissing;
        if (blocking.length) {
            toastNotify.warning(`Complete: ${blocking.join(", ")}`);
            return;
        }
        setSaving(true);
        try {
            const payload = {
                ...form,
                audience_id: Number(form.audience_id),
                scheduled_at: form.scheduled_at || null,
                scheduled_timezone: form.scheduled_at ? scheduleTimezone : null,
            };
            const response = campaignId
                ? await marketingService.updateCampaign(campaignId, payload)
                : await marketingService.createCampaign(payload);
            const campaign = response.data?.data;
            if (launch) {
                try {
                    await marketingService.launchCampaign(campaign.id);
                } catch (error) {
                    const launchError =
                        error.response?.data?.message ||
                        "Check Marketing Settings, then try again.";
                    navigate("/admin/marketing/campaigns", {
                        state: {
                            notification: {
                                type: "warning",
                                message: `Campaign saved as a draft, but it was not launched. ${launchError}`,
                            },
                        },
                    });
                    return;
                }
            }
            navigate("/admin/marketing/campaigns", {
                state: {
                    notification: {
                        type: "success",
                        message: launch
                            ? form.scheduled_at
                                ? "Campaign scheduled successfully."
                                : "Campaign launched successfully."
                            : "Campaign saved as a draft.",
                    },
                },
            });
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message ||
                    Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
                    "Unable to save campaign"
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading)
        return (
            <div className="bg-slate-50/70 p-6">
                <LoadingBlock />
            </div>
        );

    return (
        <div className="min-h-full bg-slate-50/70">
            <header className="border-b border-slate-200 bg-white px-4 py-4 md:px-6">
                <div className="mx-auto flex max-w-5xl items-center gap-3">
                    <Button
                        size="icon"
                        variant="ghost"
                        title="Back to campaigns"
                        onClick={() => navigate("/admin/marketing/campaigns")}
                    >
                        <ArrowLeft />
                    </Button>
                    <div>
                        <h1 className="text-xl font-semibold text-slate-950">
                            {campaignId ? "Edit campaign" : "Create campaign"}
                        </h1>
                        <p className="text-sm text-slate-500">
                            Choose your audience, prepare your message, and set when it should
                            send.
                        </p>
                    </div>
                </div>
            </header>
            <div className="border-b border-slate-200 bg-white px-4 py-4 md:px-6">
                <nav className="relative mx-auto flex max-w-5xl items-start justify-between px-1 md:px-2">
                    <span className="absolute left-[18px] right-[18px] top-[17px] h-0.5 bg-slate-200 md:left-[26px] md:right-[26px]">
                        <span
                            className="block h-full bg-emerald-400 transition-[width] duration-300"
                            style={{
                                width: `${((step - 1) / (steps.length - 1)) * 100}%`,
                            }}
                        />
                    </span>
                    {steps.map(({ label, icon: Icon }, index) => {
                        const number = index + 1;
                        const complete = number < step;
                        const active = number === step;
                        return (
                            <button
                                key={label}
                                type="button"
                                disabled={number > step}
                                onClick={() => number < step && setStep(number)}
                                className="group relative z-10 flex min-w-12 flex-col items-center gap-1.5 text-xs md:min-w-16"
                            >
                                <span
                                    className={`relative z-10 flex size-9 items-center justify-center rounded-full border-2 ${complete ? "border-emerald-500 bg-emerald-500 text-white" : active ? "border-violet-600 bg-violet-50 text-violet-700" : "border-slate-200 bg-white text-slate-400"}`}
                                >
                                    {complete ? (
                                        <Check className="size-4" />
                                    ) : (
                                        <Icon className="size-4" />
                                    )}
                                </span>
                                <span
                                    className={
                                        active
                                            ? "font-semibold text-violet-700"
                                            : complete
                                              ? "font-medium text-slate-700"
                                              : "text-slate-400"
                                    }
                                >
                                    {label}
                                </span>
                            </button>
                        );
                    })}
                </nav>
            </div>
            <main className="mx-auto max-w-5xl px-4 py-5 md:px-6 md:py-6">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
                    {step === 1 ? (
                        <GoalStep form={form} onChoose={chooseObjective} onPatch={patch} />
                    ) : null}
                    {step === 2 ? (
                        <AudienceStep
                            form={form}
                            audiences={audiences}
                            selected={selectedAudience}
                            sources={meta.audience_sources || []}
                            can={can}
                            onPatch={patch}
                            onAudienceSaved={(audience) => {
                                setAudiences((current) => [
                                    ...current.filter((item) => item.id !== audience.id),
                                    audience,
                                ]);
                            }}
                            onAudienceRemoved={(audienceId) => {
                                setAudiences((current) =>
                                    current.filter((item) => item.id !== audienceId)
                                );
                                if (String(form.audience_id) === String(audienceId)) {
                                    patch({ audience_id: "" });
                                }
                            }}
                        />
                    ) : null}
                    {step === 3 ? (
                        <MessageStep
                            form={form}
                            readiness={readiness}
                            senderAccounts={meta.sender_accounts || []}
                            providerTemplates={meta.provider_templates || []}
                            onPatch={patch}
                            onSelect={selectChannel}
                            onUpdate={updateChannel}
                        />
                    ) : null}
                    {step === 4 ? (
                        <DeliveryStep
                            form={form}
                            audience={selectedAudience}
                            scheduleTimezone={scheduleTimezone}
                            onPatch={patch}
                        />
                    ) : null}
                    {step === 5 ? (
                        <ReviewStep
                            form={form}
                            audience={selectedAudience}
                            senderAccounts={meta.sender_accounts || []}
                            scheduleTimezone={scheduleTimezone}
                            missing={missing}
                            onGo={setStep}
                        />
                    ) : null}
                </section>
            </main>
            <footer className="sticky bottom-0 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-6">
                <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            disabled={saving}
                            onClick={() =>
                                step === 1
                                    ? navigate("/admin/marketing/campaigns")
                                    : setStep(step - 1)
                            }
                        >
                            <ArrowLeft />
                            {step === 1 ? "Cancel" : "Back"}
                        </Button>
                        {step === 5 ? (
                            <Button
                                variant="outline"
                                disabled={saving || draftMissing.length > 0}
                                onClick={() => save(false)}
                            >
                                <Save />
                                Save as draft
                            </Button>
                        ) : null}
                        <Button
                            disabled={saving || !stepReady() || (step === 5 && missing.length > 0)}
                            onClick={() => (step < 5 ? setStep(step + 1) : save(true))}
                        >
                            {saving ? (
                                "Working…"
                            ) : step < 5 ? (
                                <>
                                    Continue
                                    <ArrowRight />
                                </>
                            ) : (
                                <>
                                    <Send />
                                    {form.scheduled_at ? "Schedule campaign" : "Launch campaign"}
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            </footer>
            <AlertDialog
                open={Boolean(pendingObjective)}
                onOpenChange={(open) => !open && setPendingObjective("")}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Change campaign type?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Changing the campaign type will replace the prepared channel messages.
                            Your campaign name, audience and delivery settings will remain
                            unchanged.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep current type</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                const objective = pendingObjective;
                                setPendingObjective("");
                                applyObjective(objective);
                            }}
                        >
                            Replace prepared messages
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function SectionTitle({ title, description }) {
    return (
        <div className="mb-6">
            <h2 className="text-xl font-semibold text-slate-950">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
    );
}

function RequiredFieldLabel({ children }) {
    return (
        <p className="mb-2 text-sm font-medium text-slate-700">
            {children}
            <span className="ml-1 text-rose-600" aria-hidden="true">*</span>
        </p>
    );
}

function GoalStep({ form, onChoose, onPatch }) {
    const selected = objectives[form.objective];
    return (
        <>
            <div className="mb-7">
                <Field label="Campaign name" required>
                    <input
                        autoFocus
                        required
                        className={fieldClass}
                        maxLength={150}
                        value={form.name}
                        onChange={(event) => onPatch({ name: event.target.value })}
                        placeholder="e.g. Eid holiday offer — returning customers"
                    />
                </Field>
            </div>
            <SectionTitle
                title="What type of campaign do you want to create?"
                description="Choose a type and we will prepare editable starting content and recommendations. Nothing is sent before final review."
            />
            <RequiredFieldLabel>Campaign type</RequiredFieldLabel>
            <div className="grid gap-3 md:grid-cols-2">
                {Object.entries(objectives).map(([key, item]) => {
                    const ObjectiveIcon = item.icon || Sparkles;

                    return (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onChoose(key)}
                            className={`rounded-xl border p-4 text-left transition ${form.objective === key ? "border-violet-500 bg-violet-50 ring-2 ring-violet-100" : "border-slate-200 hover:border-violet-300"}`}
                        >
                            <div className="flex items-start gap-3">
                                <span className="rounded-lg bg-white p-2 text-violet-600 shadow-sm">
                                    <ObjectiveIcon className="size-4" />
                                </span>
                                <div>
                                    <p className="font-semibold text-slate-900">{item.label}</p>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">
                                        {item.description}
                                    </p>
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>
            {selected ? (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
                    <div>
                        <p className="font-semibold">Prepared starting point</p>
                        <p className="mt-1">
                            {selected.result} You can customize everything in the next steps.
                        </p>
                    </div>
                </div>
            ) : null}
        </>
    );
}

function AudienceStep({
    form,
    audiences,
    selected,
    sources,
    can,
    onPatch,
    onAudienceSaved,
    onAudienceRemoved,
}) {
    const confirmModal = useConfirmAlertModalHook();
    const [activeSource, setActiveSource] = useState(
        () => audienceSourceKey(selected) || sources[0]?.key || "customers"
    );
    const [builderOpen, setBuilderOpen] = useState(false);
    const [editingAudience, setEditingAudience] = useState(null);
    const [workingId, setWorkingId] = useState(null);
    const active = audiences.filter((item) => item.is_active);
    const visible = active.filter((item) => audienceSourceKey(item) === activeSource);
    const source = sources.find((item) => item.key === activeSource);

    useEffect(() => {
        if (!sources.length || sources.some((item) => item.key === activeSource)) return;
        setActiveSource(sources[0].key);
    }, [activeSource, sources]);

    const saveAudience = (audience, previous = null, shouldSelect = false) => {
        const saved = {
            ...audience,
            campaigns_count: audience.campaigns_count ?? previous?.campaigns_count ?? 0,
        };
        onAudienceSaved(saved);
        if (shouldSelect) onPatch({ audience_id: String(saved.id) });
    };

    const duplicateAudience = async (audience) => {
        setWorkingId(audience.id);
        try {
            const response = await marketingService.createAudience({
                name: audience.name + " (Copy)",
                description: audience.description,
                filters: audience.filters || {},
                is_active: true,
            });
            const saved = response.data?.data;
            saveAudience(saved, null, true);
            setActiveSource(audienceSourceKey(saved));
            toastNotify.success("Audience duplicated and selected.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to duplicate audience");
        } finally {
            setWorkingId(null);
        }
    };

    const toggleAudience = async (audience) => {
        if (audience.is_active) {
            const confirmed = await confirmModal.configAlertModal({
                title: "Archive Audience",
                message:
                    "Archive this audience? It will be hidden from new campaigns, while campaign history remains available.",
                type: "warning",
                confirmText: "Archive",
                cancelText: "Cancel",
            });
            if (!confirmed) return;
        }

        setWorkingId(audience.id);
        try {
            const response = await marketingService.updateAudience(audience.id, {
                name: audience.name,
                description: audience.description,
                filters: audience.filters || {},
                is_active: !audience.is_active,
            });
            const saved = response.data?.data;
            saveAudience(saved, audience);
            if (audience.is_active && String(form.audience_id) === String(audience.id)) {
                onPatch({ audience_id: "" });
            }
            toastNotify.success(audience.is_active ? "Audience archived." : "Audience activated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update audience");
        } finally {
            setWorkingId(null);
            confirmModal.handleAlertClose();
        }
    };

    const deleteAudience = async (audience) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Audience",
            message: "Permanently delete this unused audience? This cannot be undone.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        setWorkingId(audience.id);
        try {
            await marketingService.deleteAudience(audience.id);
            onAudienceRemoved(audience.id);
            toastNotify.success("Audience deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete audience");
        } finally {
            setWorkingId(null);
            confirmModal.handleAlertClose();
        }
    };

    return (
        <>
            <SectionTitle
                title="Who should receive it?"
                description="Choose a saved audience or create one with filters. Recipient details are snapshotted only when the campaign launches."
            />
            <RequiredFieldLabel>Audience</RequiredFieldLabel>
            <div className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3">
                    <AudienceSourceTabs
                        sources={sources}
                        value={activeSource}
                        onChange={setActiveSource}
                    />
                    {can("marketing-audiences-create") ? (
                        <Button
                            type="button"
                            variant="outline"
                            className="bg-white"
                            onClick={() => {
                                setEditingAudience(null);
                                setBuilderOpen(true);
                            }}
                        >
                            <Plus className="size-4" />
                            Create custom audience
                        </Button>
                    ) : null}
                </div>
                {source ? (
                    <p className="border-t border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-500">
                        {source.description}
                    </p>
                ) : null}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
                {visible.map((item) => (
                    <div
                        key={item.id}
                        className={
                            String(form.audience_id) === String(item.id)
                                ? "relative overflow-hidden rounded-xl border border-violet-500 bg-violet-50 ring-2 ring-violet-100"
                                : "relative overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-violet-300 hover:shadow-sm"
                        }
                    >
                        <button
                            type="button"
                            className="w-full p-4 pr-12 text-left"
                            onClick={() => onPatch({ audience_id: String(item.id) })}
                        >
                            <div className="flex items-start gap-3">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                                    <Users className="size-4" />
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate font-semibold text-slate-900">
                                        {item.name}
                                    </p>
                                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                                        {item.description || "Saved marketing audience"}
                                    </p>
                                </div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2 pl-12 text-xs">
                                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700">
                                    {Number(item.estimated_count || 0).toLocaleString()} {audienceSourceKey(item) === "newsletter" ? "subscribers" : audienceSourceKey(item) === "crm" ? "leads" : "customers"}
                                </span>
                                {String(form.audience_id) === String(item.id) ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                                        <CheckCircle2 className="size-3.5" />
                                        Selected
                                    </span>
                                ) : null}
                            </div>
                        </button>
                        <div className="absolute right-2 top-2">
                            <AudienceActionsMenu
                                audience={item}
                                busy={workingId === item.id}
                                canEdit={can("marketing-audiences-edit")}
                                canCreate={can("marketing-audiences-create")}
                                canDelete={can("marketing-audiences-delete")}
                                onEdit={(audience) => {
                                    setEditingAudience(audience);
                                    setBuilderOpen(true);
                                }}
                                onDuplicate={duplicateAudience}
                                onToggleActive={toggleAudience}
                                onDelete={deleteAudience}
                            />
                        </div>
                    </div>
                ))}
            </div>
            {!visible.length ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    No saved {source?.label || "customer"} audience is available. Create one here
                    with the filters you need.
                </div>
            ) : null}
            {selected ? (
                <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                    <Users className="size-5" />
                    <span>
                        <strong>{Number(selected.estimated_count || 0).toLocaleString()}</strong>{" "}
                        {audienceSourceKey(selected) === "newsletter" ? "subscribers" : audienceSourceKey(selected) === "crm" ? "leads" : "customers"} are
                        currently estimated. Contact availability is checked again during delivery.
                    </span>
                </div>
            ) : null}
            <AudienceBuilderDialog
                open={builderOpen}
                onOpenChange={(nextOpen) => {
                    setBuilderOpen(nextOpen);
                    if (!nextOpen) setEditingAudience(null);
                }}
                sources={sources}
                initialSource={activeSource}
                audience={editingAudience}
                onSaved={(audience) => {
                    setActiveSource(audienceSourceKey(audience));
                    saveAudience(
                        audience,
                        editingAudience,
                        !editingAudience || String(form.audience_id) === String(editingAudience.id)
                    );
                }}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}

function MessageStep({
    form,
    readiness,
    senderAccounts,
    providerTemplates,
    onPatch,
    onSelect,
    onUpdate,
}) {
    const [previewOpen, setPreviewOpen] = useState(false);
    const channel = form.channels[0] || null;
    const detectedLinks = trackableLinks(channel);
    const activeSenderAccounts = senderAccounts.filter(
        (account) => account.channel === channel?.channel
    );
    const messageComplete = (channel) =>
        Boolean(
            hasMessageContent(channel?.content) &&
            (channel.channel !== "email" || channel.subject?.trim()) &&
            (channel.channel !== "whatsapp" || channel.template_key?.trim())
        );

    const updateSender = (channel, value) =>
        onPatch({
            tracking: {
                ...form.tracking,
                sender_accounts: {
                    ...(form.tracking.sender_accounts || {}),
                    [channel]: value ? Number(value) : null,
                },
            },
        });

    return (
        <>
            <SectionTitle
                title="Choose a channel and write your message"
                description="Select one channel for this campaign. You can duplicate it later to use another channel."
            />
            <RequiredFieldLabel>Channel</RequiredFieldLabel>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div
                    className="grid gap-3 border-b border-slate-200 bg-slate-50/70 p-3 md:grid-cols-3 md:p-4"
                    role="radiogroup"
                    aria-label="Campaign channel"
                >
                    {Object.entries(channelMeta).map(([key, meta]) => {
                        const selectedChannel = form.channels.find((item) => item.channel === key);
                        const selected = Boolean(selectedChannel);
                        const complete = selected && messageComplete(selectedChannel);
                        const providerReady = readiness[key]?.configured;
                        const Icon = meta.icon;

                        return (
                            <button
                                type="button"
                                key={key}
                                role="radio"
                                aria-checked={selected}
                                onClick={() => onSelect(key)}
                                className={
                                    selected
                                        ? "flex min-w-0 items-center gap-3 rounded-xl border-2 border-violet-500 bg-violet-50/70 p-3 text-left shadow-sm"
                                        : "flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-violet-300"
                                }
                            >
                                <span
                                    className={
                                        selected
                                            ? "flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white"
                                            : "flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400"
                                    }
                                >
                                    <Icon className="size-4" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex min-w-0 items-center justify-between gap-2">
                                        <span
                                            className={
                                                selected
                                                    ? "truncate text-sm font-semibold text-slate-900"
                                                    : "truncate text-sm font-medium text-slate-600"
                                            }
                                        >
                                            {meta.label}
                                        </span>
                                        <span
                                            className={
                                                selected
                                                    ? "flex size-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white"
                                                    : "size-5 shrink-0 rounded-full border-2 border-slate-300"
                                            }
                                        >
                                            {selected ? <Check className="size-3" /> : null}
                                        </span>
                                    </span>
                                    <span
                                        className={
                                            providerReady
                                                ? "mt-1 block truncate text-[11px] font-medium text-emerald-600"
                                                : "mt-1 block truncate text-[11px] font-medium text-amber-600"
                                        }
                                    >
                                        {providerReady ? "Provider ready" : "Setup required"}
                                    </span>
                                    {selected ? (
                                        complete && providerReady ? (
                                            <span className="mt-1 flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                                                <CheckCircle2 className="size-3" /> Ready
                                            </span>
                                        ) : (
                                            <span
                                                className={
                                                    complete
                                                        ? "mt-1 flex items-center gap-1 text-[10px] font-medium text-amber-600"
                                                        : "mt-1 flex items-center gap-1 text-[10px] font-medium text-rose-600"
                                                }
                                            >
                                                <CircleAlert className="size-3" />
                                                {complete ? "Setup needed" : "Incomplete"}
                                            </span>
                                        )
                                    ) : null}
                                </span>
                            </button>
                        );
                    })}
                </div>
                {form.channels.length ? (
                    <>
                        {channel ? (
                            <div className="p-4 md:p-5">
                                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                                    <h3 className="pb-1 font-semibold text-slate-900">
                                        {channelMeta[channel.channel].label} message
                                    </h3>
                                    {readiness[channel.channel]?.configured &&
                                    activeSenderAccounts.length === 1 ? (
                                        <div className="flex w-full items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 sm:w-80 sm:max-w-xs">
                                            <div className="min-w-0">
                                                <p className="text-[11px] font-medium text-emerald-700">
                                                    Send from
                                                </p>
                                                <p className="truncate text-sm font-semibold text-slate-800">
                                                    {activeSenderAccounts[0].label}
                                                </p>
                                                <p className="text-[10px] text-emerald-700">
                                                    Selected automatically
                                                </p>
                                            </div>
                                            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                                        </div>
                                    ) : null}
                                    {readiness[channel.channel]?.configured &&
                                    activeSenderAccounts.length > 1 ? (
                                        <label className="grid w-full gap-1.5 text-sm font-medium text-slate-700 sm:w-80 sm:max-w-xs">
                                            <span className="text-xs font-semibold text-slate-500">
                                                Send from
                                            </span>
                                            <select
                                                className={fieldClass}
                                                value={
                                                    form.tracking.sender_accounts?.[
                                                        channel.channel
                                                    ] || ""
                                                }
                                                onChange={(event) =>
                                                    updateSender(
                                                        channel.channel,
                                                        event.target.value
                                                    )
                                                }
                                            >
                                                <option value="">
                                                    Select sender automatically (Recommended)
                                                </option>
                                                {activeSenderAccounts.map((account) => (
                                                    <option key={account.id} value={account.id}>
                                                        {account.label}
                                                        {account.is_default
                                                            ? " - Marketing default"
                                                            : ""}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    ) : null}
                                </div>
                                {!readiness[channel.channel]?.configured ? (
                                    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="flex min-w-0 items-start gap-2.5">
                                            <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                                            <div>
                                                <p className="text-sm font-semibold text-amber-900">
                                                    {channelMeta[channel.channel].label} setup
                                                    required
                                                </p>
                                                <p className="mt-0.5 text-xs leading-5 text-amber-700">
                                                    You can prepare the message now, but the
                                                    campaign cannot send until an account is
                                                    configured.
                                                </p>
                                            </div>
                                        </div>
                                        <Link
                                            to={`/admin/settings?tab=communication&channel=${channel.channel}`}
                                            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-800 transition hover:border-amber-400 hover:bg-amber-100"
                                        >
                                            Configure {channelMeta[channel.channel].label}
                                            <ArrowRight className="size-3.5" />
                                        </Link>
                                    </div>
                                ) : null}
                                {channel.channel === "email" ? (
                                    <Field label="Subject line" required>
                                        <input
                                            required
                                            className={fieldClass}
                                            maxLength={200}
                                            value={channel.subject}
                                            onChange={(event) =>
                                                onUpdate(
                                                    channel.channel,
                                                    "subject",
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </Field>
                                ) : null}
                                {channel.channel === "whatsapp" ? (
                                    <Field
                                        label="Approved Meta template"
                                        hint="Choose a template with one body variable. The personalized campaign message fills that variable."
                                        required
                                    >
                                        <select
                                            required
                                            className={fieldClass}
                                            value={channel.template_key || ""}
                                            onChange={(event) =>
                                                onUpdate(
                                                    channel.channel,
                                                    "template_key",
                                                    event.target.value
                                                )
                                            }
                                        >
                                            <option value="">Select an approved template</option>
                                            {(providerTemplates || [])
                                                .filter(
                                                    (template) =>
                                                        template.category === "marketing" &&
                                                        templateVariableCount(template) === 1 &&
                                                        (!form.tracking.sender_accounts?.whatsapp ||
                                                            !template.account_id ||
                                                            Number(template.account_id) ===
                                                                Number(
                                                                    form.tracking.sender_accounts
                                                                        .whatsapp
                                                                ))
                                                )
                                                .map((template) => (
                                                    <option
                                                        key={template.id}
                                                        value={template.name}
                                                    >
                                                        {template.name} ({template.language})
                                                    </option>
                                                ))}
                                        </select>
                                    </Field>
                                ) : null}
                                <div
                                    className={
                                        channel.channel === "email" ||
                                        channel.channel === "whatsapp"
                                            ? "mt-4"
                                            : ""
                                    }
                                >
                                    <div className="grid gap-1.5 text-sm font-medium text-slate-700">
                                        <span className="flex items-center justify-between gap-3">
                                            <span>
                                                {channel.channel === "whatsapp"
                                                    ? "Template body variable {{1}}"
                                                    : "Message"}
                                                <span className="ml-1 text-rose-600" aria-hidden="true">*</span>
                                            </span>
                                            {channel.channel !== "email" ? (
                                                <span className="shrink-0 text-xs font-normal text-slate-400">
                                                    {channel.content?.length || 0} characters
                                                </span>
                                            ) : null}
                                        </span>
                                        {channel.channel === "email" ? (
                                            <MiniTextEditor
                                                value={channel.content}
                                                onChange={(value) =>
                                                    onUpdate(channel.channel, "content", value)
                                                }
                                                placeholder="Write your email message..."
                                                minHeight={180}
                                                maxHeight={360}
                                                semanticHtml
                                                allowImage
                                            />
                                        ) : (
                                            <textarea
                                                required
                                                className={`${textareaClass} min-h-36`}
                                                maxLength={20000}
                                                value={channel.content}
                                                onChange={(event) =>
                                                    onUpdate(
                                                        channel.channel,
                                                        "content",
                                                        event.target.value
                                                    )
                                                }
                                            />
                                        )}
                                        <span className="text-xs font-normal text-slate-400">
                                            Personalization: {"{{customer_name}}"}
                                        </span>
                                    </div>
                                </div>
                                {channel.channel === "email" || detectedLinks.length ? (
                                    <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
                                        <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                                            <p className="text-sm font-semibold text-slate-800">
                                                Message tracking
                                            </p>
                                            <p className="mt-0.5 text-xs text-slate-500">
                                                Choose what you want to measure for this campaign.
                                            </p>
                                        </div>
                                        <div className="divide-y divide-slate-100">
                                            {channel.channel === "email" ? (
                                                <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                                            <Eye className="size-4" />
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-semibold text-slate-800">
                                                                Track email opens
                                                            </p>
                                                            <p className="mt-0.5 text-xs leading-5 text-slate-500">
                                                                Count customers who open this email.
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <ToggleButton
                                                        tooltip={false}
                                                        isActive={
                                                            channel.configuration?.track_opens !==
                                                            false
                                                        }
                                                        onClick={(active) =>
                                                            onUpdate(
                                                                channel.channel,
                                                                "configuration",
                                                                {
                                                                    ...(channel.configuration ||
                                                                        {}),
                                                                    track_opens: active,
                                                                }
                                                            )
                                                        }
                                                    />
                                                </div>
                                            ) : null}
                                            {detectedLinks.length ? (
                                                <div className="px-4 py-3.5">
                                                    <div className="flex items-center justify-between gap-4">
                                                        <div className="flex min-w-0 items-center gap-3">
                                                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                                                <Link2 className="size-4" />
                                                            </span>
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-semibold text-slate-800">
                                                                    Track link clicks
                                                                </p>
                                                                <p className="mt-0.5 text-xs leading-5 text-slate-500">
                                                                    {channel.channel === "email"
                                                                        ? "Count customers who click links in this email."
                                                                        : "Send tracked short links that open the original page."}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <ToggleButton
                                                            tooltip={false}
                                                            isActive={
                                                                channel.configuration
                                                                    ?.track_clicks !== false
                                                            }
                                                            onClick={(active) =>
                                                                onUpdate(
                                                                    channel.channel,
                                                                    "configuration",
                                                                    {
                                                                        ...(channel.configuration ||
                                                                            {}),
                                                                        track_clicks: active,
                                                                    }
                                                                )
                                                            }
                                                        />
                                                    </div>
                                                    {channel.channel !== "email" &&
                                                    channel.configuration?.track_clicks !== false ? (
                                                        <div className="ml-11 mt-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs">
                                                            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
                                                                <p className="truncate font-medium text-slate-600" title={detectedLinks[0]}>
                                                                    {detectedLinks[0]}
                                                                </p>
                                                                <ArrowRight className="hidden size-3.5 text-slate-400 sm:block" />
                                                                <p className="truncate font-semibold text-sky-700" title={sampleTrackedLink()}>
                                                                    {sampleTrackedLink()}
                                                                </p>
                                                            </div>
                                                            <p className="mt-2 text-slate-500">
                                                                Preview example · Each customer gets
                                                                a unique tracked link.
                                                            </p>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                ) : null}
                                {channel.channel === "email" ? (
                                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                                        <div className="flex items-start justify-between gap-4">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-slate-800">
                                                    Add an unsubscribe link
                                                </p>
                                                <p className="mt-0.5 text-xs leading-5 text-slate-500">
                                                    Customers can use this link to stop receiving future marketing emails.
                                                </p>
                                            </div>
                                            <ToggleButton
                                                tooltip={false}
                                                isActive={Boolean(
                                                    channel.configuration?.unsubscribe_enabled
                                                )}
                                                onClick={(active) =>
                                                    onUpdate(channel.channel, "configuration", {
                                                        ...(channel.configuration || {}),
                                                        unsubscribe_enabled: active,
                                                    })
                                                }
                                            />
                                        </div>
                                        {channel.configuration?.unsubscribe_enabled ? (
                                            <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(180px,0.4fr)]">
                                                <Field label="Unsubscribe message">
                                                    <input
                                                        className={fieldClass}
                                                        maxLength={200}
                                                        value={channel.configuration?.unsubscribe_message || ""}
                                                        placeholder="You are receiving this marketing email from our business."
                                                        onChange={(event) =>
                                                            onUpdate(channel.channel, "configuration", {
                                                                ...(channel.configuration || {}),
                                                                unsubscribe_message: event.target.value,
                                                            })
                                                        }
                                                    />
                                                </Field>
                                                <Field label="Unsubscribe link text">
                                                    <input
                                                        className={fieldClass}
                                                        maxLength={60}
                                                        value={channel.configuration?.unsubscribe_link_label || ""}
                                                        placeholder="Unsubscribe"
                                                        onChange={(event) =>
                                                            onUpdate(channel.channel, "configuration", {
                                                                ...(channel.configuration || {}),
                                                                unsubscribe_link_label: event.target.value,
                                                            })
                                                        }
                                                    />
                                                </Field>
                                            </div>
                                        ) : null}
                                    </div>
                                ) : null}
                                <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setPreviewOpen(true)}
                                    >
                                        <Eye className="size-4" />
                                        Preview message
                                    </Button>
                                </div>
                            </div>
                        ) : null}
                    </>
                ) : (
                    <div className="p-8 text-center">
                        <Mail className="mx-auto size-8 text-slate-300" />
                        <p className="mt-3 text-sm font-semibold text-slate-700">
                            Choose a channel
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                            The message editor will appear here.
                        </p>
                    </div>
                )}
            </div>
            <AlertDialog open={previewOpen} onOpenChange={setPreviewOpen}>
                <AlertDialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Message preview</AlertDialogTitle>
                    </AlertDialogHeader>
                    {channel?.channel === "email" ? (
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                            <div className="border-b border-slate-200 bg-white px-4 py-3">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                    Subject
                                </p>
                                <p className="mt-1 text-sm font-semibold text-slate-800">
                                    {previewContent(channel.subject) || "No subject added"}
                                </p>
                            </div>
                            <iframe
                                title="Email message preview"
                                sandbox=""
                                srcDoc={emailPreviewDocument(channel)}
                                className="h-[52vh] min-h-80 w-full bg-white"
                            />
                        </div>
                    ) : channel ? (
                        <div className="mx-auto w-full max-w-sm rounded-[2rem] border-8 border-slate-800 bg-slate-100 p-4 shadow-lg">
                            <p className="mb-4 text-center text-xs font-semibold text-slate-500">
                                {channelMeta[channel.channel].label}
                            </p>
                            <div className="ml-auto max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-emerald-100 px-4 py-3 text-sm leading-6 text-slate-800 shadow-sm">
                                {textMessagePreview(channel) || "No message added"}
                            </div>
                            {detectedLinks.length && channel.configuration?.track_clicks !== false ? (
                                <p className="mt-4 rounded-lg bg-sky-50 px-3 py-2 text-center text-xs leading-5 text-sky-800">
                                    This preview shows a sample tracked link. Each customer receives a unique link.
                                </p>
                            ) : null}
                        </div>
                    ) : null}
                    <AlertDialogDescription className="text-xs text-slate-500">
                        Sample customer: {previewCustomerName}
                    </AlertDialogDescription>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Close preview</AlertDialogCancel>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

function DeliveryStep({ form, audience, scheduleTimezone, onPatch }) {
    const estimatedDays = estimateCampaignDays(
        Number(audience?.estimated_count || 0),
        form.daily_recipient_limit,
        form.hourly_recipient_limit,
        form.sending_schedule,
    );
    const minimumSchedule = getDateTimeInputValue(
        new Date(Date.now() + 60 * 1000),
        scheduleTimezone,
    );
    const updateLimit = (key, value) =>
        onPatch({
            [key]: value === "" ? null : Math.min(100000, Math.max(1, Number(value) || 1)),
        });

    return (
        <>
            <SectionTitle
                title="Schedule campaign"
                description="Choose when the campaign starts, which days and hours it can send, and its delivery pace."
            />
            <div>
                <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                        When should this campaign start?
                        <span className="ml-1 text-rose-600" aria-hidden="true">*</span>
                    </h3>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <button
                            type="button"
                            onClick={() =>
                                onPatch({ start_mode: "asap", scheduled_at: "" })
                            }
                            className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${form.start_mode !== "scheduled" ? "border-violet-400 bg-violet-50 ring-1 ring-violet-200" : "border-slate-200 bg-white hover:border-slate-300"}`}
                        >
                            <span
                                className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${form.start_mode !== "scheduled" ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"}`}
                            >
                                <Send className="size-4" />
                            </span>
                            <span>
                                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                                    <span>Start as soon as possible</span>
                                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                                        Recommended
                                    </span>
                                </span>
                                <span className="mt-1 block text-xs leading-5 text-slate-500">
                                    Starts after launch at the next allowed day and time.
                                </span>
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onPatch({ start_mode: "scheduled" })}
                            className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${form.start_mode === "scheduled" ? "border-violet-400 bg-violet-50 ring-1 ring-violet-200" : "border-slate-200 bg-white hover:border-slate-300"}`}
                        >
                            <span
                                className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${form.start_mode === "scheduled" ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"}`}
                            >
                                <CalendarClock className="size-4" />
                            </span>
                            <span>
                                <span className="block text-sm font-semibold text-slate-900">
                                    Schedule for later
                                </span>
                                <span className="mt-1 block text-xs leading-5 text-slate-500">
                                    Choose a future date and time to start the campaign.
                                </span>
                            </span>
                        </button>
                    </div>
                    {form.start_mode === "scheduled" ? (
                        <div className="mt-4 max-w-md">
                            <DateTimeInput
                                label="Campaign start date and time"
                                name="scheduled_at"
                                value={form.scheduled_at}
                                min={minimumSchedule}
                                required
                                onChange={(value) => onPatch({ scheduled_at: value })}
                            />
                        </div>
                    ) : null}
                </div>
                <div className="my-6 border-t border-slate-200" />
                <SendingScheduleFields
                    value={form.sending_schedule}
                    onChange={(key, value) =>
                        onPatch({
                            sending_schedule: {
                                ...form.sending_schedule,
                                [key]: value,
                            },
                        })
                    }
                />
            </div>
            <div className="mt-6 border-t border-slate-200 pt-6">
                <h3 className="mb-4 text-sm font-semibold text-slate-900">Sending limits</h3>
                <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                    <Field
                        label="Daily sending limit"
                        hint="Maximum recipients to send to each day. Leave blank for no campaign limit."
                    >
                        <input
                            type="number"
                            min={1}
                            max={100000}
                            className={fieldClass}
                            value={form.daily_recipient_limit ?? ""}
                            placeholder="e.g. 500"
                            onChange={(event) =>
                                updateLimit("daily_recipient_limit", event.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label="Hourly sending limit"
                        hint="Maximum recipients to send to each hour. Leave blank for no campaign limit."
                    >
                        <input
                            type="number"
                            min={1}
                            max={100000}
                            className={fieldClass}
                            value={form.hourly_recipient_limit ?? ""}
                            placeholder="e.g. 100"
                            onChange={(event) =>
                                updateLimit("hourly_recipient_limit", event.target.value)
                            }
                        />
                    </Field>
                </div>
                {estimatedDays > 1 ? (
                    <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-sm text-sky-800">
                        Estimated duration: about {estimatedDays.toLocaleString()} days
                    </div>
                ) : null}
            </div>
        </>
    );
}

function estimateCampaignDays(audienceCount, dailyLimit, hourlyLimit, safeguards) {
    if (audienceCount < 1 || (!dailyLimit && !hourlyLimit)) {
        return 0;
    }

    const capacities = [];

    if (dailyLimit) {
        capacities.push(Number(dailyLimit));
    }

    if (hourlyLimit) {
        capacities.push(
            Math.max(1, Math.floor(Number(hourlyLimit) * allowedSendingHours(safeguards))),
        );
    }

    const effectiveDailyCapacity = Math.min(...capacities);

    return Math.ceil(audienceCount / effectiveDailyCapacity);
}

function allowedSendingHours(safeguards) {
    if (!safeguards.sending_hours_enabled) {
        return 24;
    }

    const start = timeToMinutes(safeguards.sending_hours_start);
    const end = timeToMinutes(safeguards.sending_hours_end);

    if (start === null || end === null || start === end) {
        return 24;
    }

    const sendingMinutes = end > start ? end - start : 24 * 60 - start + end;

    return Math.max(1, sendingMinutes / 60);
}

function timeToMinutes(value) {
    const match = /^(\d{2}):(\d{2})$/.exec(String(value || ""));

    if (!match) {
        return null;
    }

    return Number(match[1]) * 60 + Number(match[2]);
}

const reviewDayLabels = {
    1: "Mon",
    2: "Tue",
    3: "Wed",
    4: "Thu",
    5: "Fri",
    6: "Sat",
    7: "Sun",
};

function formatReviewTime(value) {
    const [hour, minute] = String(value || "").split(":").map(Number);

    if (!Number.isInteger(hour) || !Number.isInteger(minute)) return value || "";

    return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

function formatReviewStart(value) {
    if (!value) return "Starts at the next allowed time after launch";

    const [date, time] = value.split("T");
    const formattedDate = formatDateTime(date, "M d Y", "date");

    return `${formattedDate} at ${formatReviewTime(time)}`;
}

function ReviewStep({
    form,
    audience,
    senderAccounts,
    scheduleTimezone,
    missing,
    onGo,
}) {
    const pace = [
        form.daily_recipient_limit
            ? `${Number(form.daily_recipient_limit).toLocaleString()}/day`
            : null,
        form.hourly_recipient_limit
            ? `${Number(form.hourly_recipient_limit).toLocaleString()}/hour`
            : null,
    ].filter(Boolean);
    const selectedChannel = form.channels[0]?.channel;
    const selectedSenderId = form.tracking.sender_accounts?.[selectedChannel];
    const selectedSender = senderAccounts.find(
        (account) => String(account.id) === String(selectedSenderId),
    );
    const channel = form.channels[0];
    const hasLinks = trackableLinks(channel).length > 0;
    const tracking = [
        channel?.channel === "email"
            ? `Email opens ${channel.configuration?.track_opens === false ? "off" : "on"}`
            : null,
        hasLinks
            ? `Link clicks ${channel?.configuration?.track_clicks === false ? "off" : "on"}`
            : "No links to track",
        channel?.channel === "email"
            ? `Unsubscribe ${channel.configuration?.unsubscribe_enabled ? "on" : "off"}`
            : null,
    ].filter(Boolean);
    const operatingDays = (form.sending_schedule?.operating_days || [])
        .map((day) => reviewDayLabels[Number(day)])
        .filter(Boolean)
        .join(", ");
    const sendingHours = form.sending_schedule?.sending_hours_enabled
        ? `${formatReviewTime(form.sending_schedule.sending_hours_start)} – ${formatReviewTime(form.sending_schedule.sending_hours_end)}`
        : "Any time";
    const reviewItems = [
        { label: "Campaign", value: form.name, icon: Megaphone, step: 1 },
        { label: "Goal", value: objectives[form.objective]?.label, icon: Sparkles, step: 1 },
        {
            label: "Audience",
            value: `${audience?.name || "Not selected"} · ${Number(audience?.estimated_count || 0).toLocaleString()} estimated`,
            icon: Users,
            step: 2,
        },
        {
            label: "Channel",
            value:
                form.channels.map((channel) => channelMeta[channel.channel].label).join(", ") ||
                "None",
            icon: Mail,
            step: 3,
        },
        {
            label: "Send from",
            value: selectedSender?.label || "Select sender automatically",
            icon: Send,
            step: 3,
        },
        {
            label: "Campaign start",
            value: `${formatReviewStart(form.scheduled_at)} · ${scheduleTimezone}`,
            icon: CalendarClock,
            step: 4,
        },
        {
            label: "Sending limits",
            value: pace.length ? `Up to ${pace.join(" · ")}` : "Use available sender capacity",
            icon: Send,
            step: 4,
        },
        {
            label: "Sending days and hours",
            value: `${operatingDays || "No days selected"} · ${sendingHours}`,
            icon: CalendarClock,
            step: 4,
        },
        { label: "Tracking", value: tracking.join(" · "), icon: Eye, step: 3 },
    ];
    return (
        <>
            <SectionTitle
                title="Review before launch"
                description="Check the campaign details before you launch. Fix any missing information shown below."
            />
            {missing.length ? (
                <div className="mb-5 flex gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
                    <CircleAlert className="mt-0.5 size-5 shrink-0 text-rose-600" />
                    <div>
                        <p className="font-semibold text-rose-800">Missing requirements</p>
                        <p className="mt-1 text-sm text-rose-700">{missing.join(", ")}</p>
                    </div>
                </div>
            ) : (
                <div className="mb-5 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
                    <div>
                        <p className="font-semibold text-emerald-800">Ready to launch</p>
                        <p className="mt-1 text-sm text-emerald-700">
                            The campaign is ready with the selected channel and sending rules.
                        </p>
                    </div>
                </div>
            )}
            <div className="grid gap-3 md:grid-cols-2">
                {reviewItems.map(({ label, value, icon: Icon, step }) => (
                    <button
                        key={label}
                        type="button"
                        onClick={() => onGo(step)}
                        className="flex gap-3 rounded-xl border border-slate-200 p-4 text-left hover:border-violet-300"
                    >
                        <span className="rounded-lg bg-violet-50 p-2 text-violet-700">
                            <Icon className="size-4" />
                        </span>
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                {label}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-900">
                                {value || "—"}
                            </p>
                        </div>
                    </button>
                ))}
            </div>
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
                Customers without a valid email or phone number are skipped. Temporary delivery
                failures are retried automatically.
            </div>
        </>
    );
}
