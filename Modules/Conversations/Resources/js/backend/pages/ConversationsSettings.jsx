import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, ArrowRight, Bot, CheckCircle2, ChevronDown, Copy, Database, Download, FileText, Hand, LoaderCircle, Network, RefreshCw, Save, Scale, Settings, ShieldCheck, Smartphone, Trash2, Users, Webhook } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import { Input } from "@backend/components/ui/input";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { conversationsService } from "../services/conversationsService";
import { TeamsManager } from "../components/TaxonomyManagers";
import ConversationsAccounts from "./ConversationsAccounts";
import ConversationsTemplates from "./ConversationsTemplates";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

const SECTION_DEFINITIONS = [
    ["general", "General", Settings],
    ["accounts", "Channel Accounts", Smartphone, "conversations-channels"],
    ["templates", "Templates & Quick Replies", FileText, "conversations-templates"],
    ["assignment", "Assignment & Teams", Users],
    ["security", "Webhook Setup", ShieldCheck],
];

export default function ConversationsSettings() {
    const can = useCan();
    const [searchParams, setSearchParams] = useSearchParams();
    const sections = useMemo(
        () => SECTION_DEFINITIONS.filter(([, , , permission]) => !permission || can(permission)),
        [can]
    );
    const [active, setActive] = useState(() => searchParams.get("tab") || "general");
    const [settings, setSettings] = useState(null);
    const [meta, setMeta] = useState({ crm_enabled: false, teams: [], staff: [], webhook_url: "", webhook_urls: {}, webhook_accounts: [] });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!sections.some(([value]) => value === active)) {
            setActive(sections[0]?.[0] || "general");
        }
    }, [active, sections]);

    useEffect(() => {
        const requestedSection = searchParams.get("tab") || "general";

        if (sections.some(([value]) => value === requestedSection)) {
            setActive(requestedSection);
        }
    }, [searchParams, sections]);

    useEffect(() => {
        Promise.all([conversationsService.settings.show(), conversationsService.meta()])
            .then(([settingsResponse, metaResponse]) => {
                const data = settingsResponse.data?.data || {};
                setSettings(data.settings || data.defaults || {});
                setMeta({
                    crm_enabled: Boolean(data.crm_enabled),
                    teams: data.teams || [],
                    webhook_url: data.webhook_url || "",
                    webhook_urls: data.webhook_urls || {},
                    webhook_accounts: data.webhook_accounts || [],
                    staff: metaResponse.data?.data?.staff || [],
                });
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load Conversation settings."))
            .finally(() => setLoading(false));
    }, []);

    const setValue = (section, key, value) => {
        setSettings((current) => ({ ...current, [section]: { ...(current?.[section] || {}), [key]: value } }));
    };

    const save = async () => {
        setSaving(true);
        try {
            const response = await conversationsService.settings.update(settings);
            setSettings(response.data?.data?.settings || settings);
            toastNotify.success(response.data?.message || "Conversation settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save Conversation settings.");
        } finally {
            setSaving(false);
        }
    };

    const refreshTeams = () => conversationsService.meta().then((response) => setMeta((current) => ({ ...current, teams: response.data?.data?.teams || [] })));
    const refreshWebhookHealth = () => conversationsService.settings.show().then((response) => {
        const data = response.data?.data || {};
        setMeta((current) => ({
            ...current,
            webhook_url: data.webhook_url || current.webhook_url,
            webhook_urls: data.webhook_urls || current.webhook_urls,
            webhook_accounts: data.webhook_accounts || [],
        }));
    });
    const openSection = (value) => {
        setActive(value);
        setSearchParams(value === "general" ? {} : { tab: value }, { replace: true });
    };
    const settingsSectionActive = ["general", "assignment", "security"].includes(active);

    if (loading) return <div className="flex min-h-72 items-center justify-center"><LoaderCircle className="animate-spin text-cPrimary600" /></div>;
    if (!settings) return <div className="rounded-lg border border-dashed p-8 text-center text-sm text-slate-500">Settings are unavailable.</div>;

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Conversation Settings</h1>
                    <p className="mt-1 text-sm text-slate-500">Essential controls for daily Messaging operations.</p>
                </div>
                {settingsSectionActive && <Button type="button" className="gap-2" disabled={saving} onClick={save}>
                    {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}{active === "security" ? "Save Webhook Setup" : "Save Settings"}
                </Button>}
            </div>

            <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
                <nav className="h-fit rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-cDarkView">
                    {sections.map(([value, label, Icon]) => (
                        <button key={value} type="button" onClick={() => openSection(value)} className={`flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm font-medium ${active === value ? "bg-cPrimary50 text-cPrimary700 dark:bg-cPrimary900/20" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
                            <Icon size={15} />{label}
                        </button>
                    ))}
                </nav>

                <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-cDarkView">
                    {active === "general" && <GeneralSection
                        canEdit={can("conversations-settings-edit")}
                        general={settings.general}
                        inbox={settings.inbox}
                        crm={settings.crm}
                        crmAvailable={meta.crm_enabled}
                        setGeneral={(key, value) => setValue("general", key, value)}
                        setInbox={(key, value) => setValue("inbox", key, value)}
                        setCrm={(key, value) => setValue("crm", key, value)}
                    />}
                    {active === "assignment" && <AssignmentSection data={settings.assignment} meta={meta} setValue={(key, value) => setValue("assignment", key, value)} onTeamsChanged={refreshTeams} />}
                    {active === "accounts" && <ConversationsAccounts embedded />}
                    {active === "templates" && <ConversationsTemplates embedded />}
                    {active === "security" && <SecuritySection data={settings.security} metaApp={settings.meta_app || {}} setMetaApp={(key, value) => setValue("meta_app", key, value)}webhookUrl={meta.webhook_url} webhookUrls={meta.webhook_urls} accounts={meta.webhook_accounts} canVerifyAccounts={can("conversations-channels-edit")} setValue={(key, value) => setValue("security", key, value)} onRefresh={refreshWebhookHealth} />}
                </section>
            </div>
        </div>
    );
}

function GeneralSection({ canEdit, general, inbox, crm, crmAvailable, setGeneral, setInbox, setCrm }) {
    return <Section title="General" description="Essential messaging behavior in one place.">
        <SettingsBlock title="Messaging operation" description="Enable the channel and define when automated business-hours replies apply.">
            <Toggle label="Enable messaging" checked={general.enabled} onChange={(value) => setGeneral("enabled", value)} />
            <Toggle label="Use business hours for after-hours automations" checked={general.business_hours_enabled} onChange={(value) => setGeneral("business_hours_enabled", value)} />
            {general.business_hours_enabled && <div className="grid gap-4 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60 md:grid-cols-2">
                <Field label="Opening time"><Input type="time" value={general.business_hours_start} onChange={(event) => setGeneral("business_hours_start", event.target.value)} /></Field>
                <Field label="Closing time"><Input type="time" value={general.business_hours_end} onChange={(event) => setGeneral("business_hours_end", event.target.value)} /></Field>
                <p className="text-xs text-slate-400 md:col-span-2">Business hours use the system timezone configured for the application.</p>
            </div>}
        </SettingsBlock>

        <SettingsBlock title="Inbox behavior" description="Simple defaults applied whenever staff work with a conversation.">
            <ToggleGroup data={inbox} setValue={setInbox} items={[
            ["auto_mark_read", "Mark a conversation read when staff opens it"], ["reopen_closed_conversation", "Reopen a closed conversation when the customer replies"],
            ]} />
        </SettingsBlock>

        <SettingsBlock title="Channel behavior" description="How the Inbox works with Messenger and Instagram, which behave differently from WhatsApp.">
            <ToggleGroup data={inbox} setValue={setInbox} items={[
            ["use_human_agent_tag", "Messenger & Instagram: let staff reply for up to 7 days after the 24-hour window closes"],
            ["sync_contact_profile", "Fetch the customer's name and photo from Messenger & Instagram"],
            ["send_read_receipts", "Send a read receipt to the customer when staff opens the conversation"],
            ["send_typing_indicator", "Show a typing indicator to the customer while a reply is being delivered"],
            ["capture_instagram_comments", "Instagram: turn a comment on a post into a conversation"],
            ["take_thread_control", "Messenger & Instagram: claim the thread from another connected app before replying"],
            ]} />
        </SettingsBlock>

        {crmAvailable && <SettingsBlock title="CRM integration" description="Automatically connect channel contacts and leads when CRM is enabled.">
            <Toggle label="Connect conversations with CRM" checked={crm.enabled} onChange={(value) => setCrm("enabled", value)} />
            {crm.enabled && <div className="grid gap-3 md:grid-cols-2">
                <Toggle label="Create a lead automatically for a new channel contact" checked={crm.auto_create_lead} onChange={(value) => setCrm("auto_create_lead", value)} />
                <Toggle label="Avoid duplicate leads with the same phone number" checked={crm.duplicate_check} onChange={(value) => setCrm("duplicate_check", value)} />
            </div>}
        </SettingsBlock>}

        {canEdit && <SampleConversationsBlock />}
    </Section>;
}

/**
 * Lets an admin try the whole Inbox without a real Meta account. Sample
 * accounts use a sandbox driver, so replies never leave this system.
 */
function SampleConversationsBlock() {
    const [summary, setSummary] = useState(null);
    const [busy, setBusy] = useState(null);

    useEffect(() => {
        conversationsService.settings.sampleSummary().then((response) => setSummary(response.data?.data || null)).catch(() => {});
    }, []);

    const run = async (action) => {
        if (action === "clear" && !window.confirm("Remove all sample accounts, contacts and conversations?")) return;
        if (action === "import" && summary?.conversations > 0 && !window.confirm("Re-importing replaces the current sample conversations, including any replies made on them. Continue?")) return;

        setBusy(action);
        try {
            const response = action === "import" ? await conversationsService.settings.importSamples() : await conversationsService.settings.clearSamples();
            setSummary(response.data?.data || null);
            toastNotify.success(response.data?.message || "Done.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Sample conversation action failed.");
        } finally {
            setBusy(null);
        }
    };

    const imported = summary?.conversations > 0;

    return <SettingsBlock title="Sample conversations" description="Import demo WhatsApp, Messenger and Instagram conversations to test the Inbox end to end — replies, assignment, labels, automations, the 24-hour window and closing. Replies on sample conversations are simulated and never sent to Meta.">
        <div className="flex flex-col gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm">
                <Database size={16} className="shrink-0 text-cPrimary600" />
                {imported
                    ? <span><strong>{summary.conversations}</strong> sample conversations · <strong>{summary.messages}</strong> messages across {summary.accounts} sample accounts</span>
                    : <span className="text-slate-500">No sample conversations imported.</span>}
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
                {imported && <Link to="/admin/conversations/inbox"><Button type="button" size="sm" variant="outline" className="gap-1.5">Open Inbox<ArrowRight size={13} /></Button></Link>}
                {imported && <Button type="button" size="sm" variant="outline" className="gap-1.5 text-red-600" disabled={busy !== null} onClick={() => run("clear")}>
                    {busy === "clear" ? <LoaderCircle size={13} className="animate-spin" /> : <Trash2 size={13} />}Remove
                </Button>}
                <Button type="button" size="sm" className="gap-1.5" disabled={busy !== null} onClick={() => run("import")}>
                    {busy === "import" ? <LoaderCircle size={13} className="animate-spin" /> : <Download size={13} />}{imported ? "Re-import" : "Import sample conversations"}
                </Button>
            </div>
        </div>
    </SettingsBlock>;
}

function AssignmentSection({ data, meta, setValue, onTeamsChanged }) {
    const [tab, setTab] = useState("rules");
    const modes = [
        { id: "manual", title: "Admin assigns manually", description: "New chats stay available for an admin or staff member to claim.", icon: Hand },
        { id: "round_robin", title: "Share equally", description: "Distribute new chats evenly among members of one team.", icon: Scale },
        { id: "least_busy", title: "Send to least busy", description: "Choose the team member with the fewest active chats.", icon: Users },
        { id: "keyword", title: "Use automation rules", description: "Route Order, Return, Payment and other messages automatically.", icon: Bot, recommended: true },
    ];
    const selectedMode = modes.find((mode) => mode.id === data.mode) || modes[0];
    const selectedTeam = meta.teams.find((team) => Number(team.id) === Number(data.default_team_id));
    const usesTeamWorkload = ["round_robin", "least_busy"].includes(data.mode);
    const chooseMode = (mode) => {
        setValue("mode", mode);
        if (["manual", "keyword"].includes(mode)) setValue("default_team_id", null);
    };
    const setupSummary = data.mode === "manual"
        ? "New conversations remain unassigned until an admin or staff member assigns them."
        : data.mode === "keyword"
            ? "Automation rules assign matching conversations; unmatched conversations remain unassigned."
            : selectedTeam
                ? `${selectedMode.title} using members of ${selectedTeam.name}.`
                : `${selectedMode.title}; select a staff team to complete the setup.`;

    return <div className="space-y-5">
        <div><h2 className="text-lg font-semibold text-slate-900 dark:text-white">Conversation Assignment</h2><p className="mt-1 text-sm text-slate-500">Decide how new conversations reach the right team and staff.</p></div>

        <div className="flex w-fit rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <TabButton active={tab === "rules"} onClick={() => setTab("rules")} icon={Network}>Assignment Rules</TabButton>
            <TabButton active={tab === "teams"} onClick={() => setTab("teams")} icon={Users}>Teams & Staff</TabButton>
        </div>

        {tab === "rules" ? <div className="space-y-5">
            <section className="space-y-3">
                <div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">How should new conversations be assigned?</h3><p className="mt-1 text-xs text-slate-500">Choose one. You can change it at any time.</p></div>
                <div className="grid gap-3 md:grid-cols-2">{modes.map((mode) => <ModeCard key={mode.id} mode={mode} selected={data.mode === mode.id} onClick={() => chooseMode(mode.id)} />)}</div>
            </section>

            {data.mode === "keyword" && <section className="rounded-xl border border-cPrimary200 bg-cPrimary50/60 p-4 dark:border-cPrimary800 dark:bg-cPrimary900/15">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-cPrimary600 text-white"><Bot size={19} /></span><div><h3 className="text-sm font-semibold text-cPrimary900 dark:text-cPrimary200">Recommended for store operations</h3><p className="mt-1 max-w-xl text-xs leading-5 text-cPrimary700 dark:text-cPrimary300">Create rules such as “Order → Orders Team”, “Return → Support Team”, and an after-hours reply. Quick presets make each rule a short setup.</p></div></div>
                    <Link to="/admin/conversations/automations" className="shrink-0"><Button type="button" className="w-full gap-2 sm:w-auto">Open Automation Rules<ArrowRight size={14} /></Button></Link>
                </div>
            </section>}

            {usesTeamWorkload && <section className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div><h3 className="text-sm font-semibold">Choose the staff team</h3><p className="mt-1 text-xs text-slate-500">Only members of this team will receive conversations automatically.</p></div>
                <Select label="Staff team" value={data.default_team_id || ""} onChange={(value) => setValue("default_team_id", numberOrNull(value))} options={meta.teams} emptyLabel="Select a team" />
                {!data.default_team_id && <button type="button" onClick={() => setTab("teams")} className="flex w-full items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-left text-xs text-amber-800"><span>Select or create a team before using automatic staff distribution.</span><span className="font-semibold">Manage teams →</span></button>}
            </section>}

            <section className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-600" size={18} /><div><h3 className="text-sm font-semibold">Current setup</h3><p className="mt-1 text-xs leading-5 text-slate-500">{setupSummary}</p></div></div>
            </section>
        </div> : <div className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-200"><strong>How teams work:</strong> group staff by responsibility, such as Orders, Support, or Accounts. Assignment rules and automations can then route conversations to the whole team.</div>
            <TeamsManager staff={meta.staff} onChanged={onTeamsChanged} />
        </div>}
    </div>;
}

function SecuritySection({ data, metaApp = {}, setMetaApp, webhookUrl,webhookUrls = {}, accounts = [], canVerifyAccounts = false, setValue, onRefresh }) {
    const [verifying, setVerifying] = useState(null);
    const verifiedAccounts = accounts.filter((account) => account.webhook_status === "verified");
    const hasMissingAppSecret = accounts.some((account) => !account.has_app_secret);
    const hasSubscriptionError = accounts.some((account) => account.webhook_status === "failed" || account.webhook_last_error);
    const hasWebhookError = hasMissingAppSecret || hasSubscriptionError;
    const setupSteps = [
        Boolean(webhookUrl),
        Boolean(data.webhook_verify_token),
        accounts.length > 0 && !hasMissingAppSecret,
        accounts.length > 0 && verifiedAccounts.length === accounts.length,
    ];
    const completedSteps = setupSteps.filter(Boolean).length;
    const setupReady = setupSteps.every(Boolean);
    const [guideOpen, setGuideOpen] = useState(false);
    const copy = (value) => navigator.clipboard.writeText(value).then(() => toastNotify.success("Copied."));
    const generateToken = () => {
        const bytes = new Uint8Array(32);
        window.crypto.getRandomValues(bytes);
        setValue("webhook_verify_token", Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(""));
        toastNotify.success("A new verify token was generated. Save settings to apply it.");
    };
    const verifyAccount = async (account) => {
        setVerifying(account.id);
        try {
            const response = await conversationsService.accounts.verifyWebhook(account.id);
            toastNotify.success(response.data?.message || `${account.label} webhook verified.`);
            await onRefresh?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Webhook verification failed.");
            await onRefresh?.().catch(() => {});
        } finally {
            setVerifying(null);
        }
    };
    const lastReceivedAt = accounts
        .map((account) => account.last_webhook_received_at)
        .filter(Boolean)
        .sort((left, right) => new Date(right) - new Date(left))[0];

    return <Section title="Connect Channel Webhook" description="Set up the secure connection Meta uses to deliver customer messages to your Inbox.">
        <ReadinessPanel />

        <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 rounded-xl bg-slate-50 px-3 py-4 text-center dark:bg-slate-800/60">
            <ProcessStep icon={Smartphone} title="Customer message" subtitle="Received by Meta" />
            <ArrowRight size={16} className="text-slate-300" />
            <ProcessStep icon={Webhook} title="Callback URL" subtitle="Delivered securely" />
            <ArrowRight size={16} className="text-slate-300" />
            <ProcessStep icon={Activity} title="Inbox" subtitle="Ready for staff" />
        </div>

        <div className={`flex items-start gap-3 rounded-xl border p-4 ${setupReady ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/15" : "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/15"}`}>
            {setupReady ? <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600" /> : <AlertCircle size={20} className="mt-0.5 shrink-0 text-amber-600" />}
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{setupReady ? "Webhook setup is ready" : "Webhook setup needs attention"}</p>
                <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{setupReady ? "Meta can securely deliver incoming messages for every connected account." : `${completedSteps} of ${setupSteps.length} setup steps completed. Finish the guide below to start receiving messages.`}</p>
            </div>
        </div>

        <SettingsBlock title="Callback credentials" description="Each channel has its own callback URL. Paste the matching one into Meta App Dashboard → the channel's product → Configuration → Webhooks, with the same verify token.">
            {Object.entries(webhookUrls).length > 0
                ? Object.entries(webhookUrls).map(([key, item]) => (
                    <Field key={key} label={`${item.label} callback URL`}><CopyInput value={item.url} copy={copy} /></Field>
                ))
                : <Field label="Callback URL"><CopyInput value={webhookUrl} copy={copy} /></Field>}
            <Field label="Verify token" hint="Generate a strong token, save this page, then paste the same token into Meta.">
                <div className="flex gap-2">
                    <Input value={data.webhook_verify_token || ""} onChange={(event) => setValue("webhook_verify_token", event.target.value)} className="font-mono text-xs" />
                    <Button type="button" variant="outline" title="Generate secure token" onClick={generateToken}><RefreshCw size={14} /></Button>
                    <Button type="button" variant="outline" title="Copy token" disabled={!data.webhook_verify_token} onClick={() => copy(data.webhook_verify_token || "")}><Copy size={14} /></Button>
                </div>
            </Field>
        </SettingsBlock>

        <SettingsBlock title="Connect with Facebook" description="Fill these once to connect WhatsApp, Messenger and Instagram from Channel Accounts with a single Facebook login. In your Meta app, add Facebook Login for Business and create a configuration with a System-user access token that never expires.">
            <Field label="Meta App ID"><Input value={metaApp.app_id || ""} onChange={(event) => setMetaApp("app_id", event.target.value.trim())} className="font-mono text-xs" /></Field>
            <Field label="App Secret" hint={metaApp.app_secret_set ? "A secret is saved. Leave blank to keep it." : "Meta App Dashboard → App settings → Basic."}><Input type="password" autoComplete="new-password" value={metaApp.app_secret || ""} placeholder={metaApp.app_secret_set ? "••••••••••••••••" : ""} onChange={(event) => setMetaApp("app_secret", event.target.value.trim())} className="font-mono text-xs" /></Field>
            <Field label="Configuration ID" hint="Facebook Login for Business → Configurations. Include permissions: whatsapp_business_management, whatsapp_business_messaging, business_management, pages_show_list, pages_messaging, pages_manage_metadata, instagram_basic, instagram_manage_messages."><Input value={metaApp.config_id || ""} onChange={(event) => setMetaApp("config_id", event.target.value.trim())} className="font-mono text-xs" /></Field>
            <Field label="WhatsApp Configuration ID" hint="WhatsApp numbers are shared through Embedded Signup only. Facebook Login for Business → Templates → WhatsApp Embedded Signup, then paste its Configuration ID here."><Input value={metaApp.whatsapp_config_id || ""} onChange={(event) => setMetaApp("whatsapp_config_id", event.target.value.trim())} className="font-mono text-xs" /></Field>
        </SettingsBlock>

        <section className={`rounded-xl border ${hasWebhookError ? "border-red-200 dark:border-red-800" : "border-slate-200 dark:border-slate-700"}`}>
            <button type="button" onClick={() => setGuideOpen((open) => !open)} aria-expanded={guideOpen} className="flex w-full items-center justify-between gap-3 p-4 text-left">
                <div>
                    <div className="flex items-center gap-2"><h3 className="text-sm font-semibold text-slate-900 dark:text-white">Setup guide</h3><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${setupReady ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{completedSteps}/{setupSteps.length} complete</span></div>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{setupReady ? "Setup is complete. Reopen this guide whenever Meta configuration changes." : hasWebhookError ? "A subscription check failed. Open the guide and retry the failed account." : "Complete these steps once to start receiving incoming messages."}</p>
                </div>
                <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-cPrimary600">{guideOpen ? "Hide guide" : "View setup guide"}<ChevronDown size={14} className={`transition-transform ${guideOpen ? "rotate-180" : ""}`} /></span>
            </button>
            {guideOpen && <div className="space-y-3 border-t border-slate-100 p-4 dark:border-slate-800">
                <WebhookStep complete={setupSteps[0]} number="1" title="Copy your production callback URL" description="Meta must reach this public HTTPS address; localhost URLs will not work." />
                <WebhookStep complete={setupSteps[1]} number="2" title="Generate, save, and copy the verify token" description="Save this page first, then paste the exact same token into Meta." />
                <WebhookStep complete={setupSteps[2]} error={hasMissingAppSecret} number="3" title="Connect accounts with an App Secret" description="Every account needs its Phone Number ID, Business Account ID, access token, and Meta App Secret." />
                <WebhookStep complete={setupSteps[3]} error={hasSubscriptionError} number="4" title="Verify every account subscription" description="Use Verify now below and ensure Meta subscribes the app to message events." />
            </div>}
        </section>

        <SettingsBlock title="Message Connection Status" description="See whether each channel account is connected and incoming messages are reaching your Inbox.">
            <div className="grid gap-3 sm:grid-cols-3">
                <HealthMetric icon={Webhook} label="Verified accounts" value={`${verifiedAccounts.length}/${accounts.length}`} tone={accounts.length > 0 && verifiedAccounts.length === accounts.length ? "success" : "warning"} />
                <HealthMetric icon={Activity} label="Last incoming webhook" value={lastReceivedAt ? formatWebhookDate(lastReceivedAt) : "Not received yet"} />
                <HealthMetric icon={ShieldCheck} label="Signature protection" value={hasMissingAppSecret ? "App Secret required" : "Always enabled"} tone={hasMissingAppSecret ? "warning" : "success"} />
            </div>

            {accounts.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-5 text-center dark:border-slate-700"><p className="text-sm font-medium">No channel connected</p><p className="mt-1 text-xs text-slate-500">Add an account before verifying the webhook subscription.</p><Link to="?tab=accounts"><Button type="button" size="sm" className="mt-3">Open Channel Accounts</Button></Link></div> : <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {accounts.map((account) => {
                    const verified = account.webhook_status === "verified";

                    return <div key={account.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-semibold">{account.label}</p><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${verified ? "bg-emerald-100 text-emerald-700" : account.webhook_status === "failed" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{verified ? "Verified" : account.webhook_status === "failed" ? "Failed" : "Not verified"}</span>{!account.has_app_secret && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">App Secret missing</span>}</div>
                            <p className="mt-1 text-xs text-slate-500">{account.display_phone_number || "Number not provided"}{account.last_webhook_received_at ? ` · Last message ${formatWebhookDate(account.last_webhook_received_at)}` : " · No incoming webhook yet"}</p>
                            {account.webhook_last_error && <p className="mt-1 line-clamp-2 text-xs text-red-600">{account.webhook_last_error}</p>}
                        </div>
                        {!account.has_app_secret ? <Link to={account.channel === "whatsapp" ? "/admin/settings?tab=communication&channel=whatsapp" : "?tab=accounts"} className="shrink-0"><Button type="button" size="sm">Add App Secret</Button></Link> : canVerifyAccounts ? <Button type="button" size="sm" variant={verified ? "outline" : "default"} disabled={verifying === account.id} onClick={() => verifyAccount(account)} className="shrink-0 gap-1.5">
                            <RefreshCw size={13} className={verifying === account.id ? "animate-spin" : ""} />{verifying === account.id ? "Checking…" : "Verify now"}
                        </Button> : <span className="shrink-0 text-xs text-slate-400">View only</span>}
                    </div>;
                })}
            </div>}
        </SettingsBlock>

        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-500 dark:bg-slate-800">Retry and rate-limit protection use safe system defaults. Access tokens and app secrets are encrypted before storage.</p>
    </Section>;
}

function ProcessStep({ icon: Icon, title, subtitle }) {
    return <div className="min-w-0"><span className="mx-auto flex size-8 items-center justify-center rounded-lg bg-white text-cPrimary600 shadow-sm dark:bg-slate-900"><Icon size={15} /></span><p className="mt-2 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{title}</p><p className="mt-0.5 truncate text-[10px] text-slate-400">{subtitle}</p></div>;
}

function WebhookStep({ complete, error = false, number, title, description }) {
    return <div className={`flex gap-3 rounded-lg border p-3 ${error ? "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/15" : "border-slate-200 dark:border-slate-700"}`}><span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${complete ? "bg-emerald-100 text-emerald-700" : error ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}>{complete ? <CheckCircle2 size={15} /> : error ? <AlertCircle size={15} /> : number}</span><div><p className={`text-sm font-medium ${error ? "text-red-700 dark:text-red-300" : "text-slate-900 dark:text-white"}`}>{title}</p><p className={`mt-0.5 text-xs leading-5 ${error ? "text-red-600 dark:text-red-400" : "text-slate-500"}`}>{description}</p></div></div>;
}

function HealthMetric({ icon: Icon, label, value, tone = "neutral" }) {
    const toneClass = tone === "success" ? "text-emerald-600" : tone === "warning" ? "text-amber-600" : "text-cPrimary600";

    return <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60"><div className={`flex items-center gap-1.5 text-xs font-medium ${toneClass}`}><Icon size={14} />{label}</div><p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{value}</p></div>;
}

function formatWebhookDate(value) {
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? "Unknown" : formatDateTime(date);
}

function Section({ title, description, children }) { return <div className="space-y-5"><div><h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2><p className="mt-1 text-sm text-slate-500">{description}</p></div>{children}</div>; }
function SettingsBlock({ title, description, children }) { return <section className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700"><div><h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div>{children}</section>; }
function TabButton({ active, onClick, icon: Icon, children }) { return <button type="button" onClick={onClick} className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${active ? "bg-white text-cPrimary700 shadow-sm dark:bg-slate-700 dark:text-cPrimary300" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}><Icon size={14} />{children}</button>; }
function ModeCard({ mode, selected, onClick }) { const Icon = mode.icon; return <button type="button" onClick={onClick} className={`relative flex gap-3 rounded-xl border p-4 text-left transition ${selected ? "border-cPrimary500 bg-cPrimary50/60 ring-1 ring-cPrimary500 dark:bg-cPrimary900/15" : "border-slate-200 hover:border-cPrimary300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}><span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-cPrimary600 text-white" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}><Icon size={18} /></span><span className="pr-5"><span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">{mode.title}{mode.recommended && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Recommended</span>}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{mode.description}</span></span>{selected && <CheckCircle2 size={17} className="absolute right-3 top-3 text-cPrimary600" />}</button>; }
function Grid({ children }) { return <div className="grid gap-4 md:grid-cols-2">{children}</div>; }
function Field({ label, hint, children }) { return <label className="grid gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200"><span>{label}</span>{children}{hint && <span className="text-xs font-normal text-slate-400">{hint}</span>}</label>; }
function Toggle({ label, checked, onChange }) { return <label className="flex items-center justify-between gap-4 rounded-md border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-700"><span>{label}</span><input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} className="size-4 rounded border-slate-300" /></label>; }
function ToggleGroup({ data, setValue, items }) { return <div className="grid gap-3 md:grid-cols-2">{items.map(([key, label]) => <Toggle key={key} label={label} checked={data[key]} onChange={(value) => setValue(key, value)} />)}</div>; }
function Select({ label, value, onChange, options, emptyLabel = "None" }) { return <Field label={label}><select value={value} onChange={(event) => onChange(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">{emptyLabel}</option>{options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>; }
function CopyInput({ value, copy, editable = false, onChange }) { return <div className="flex gap-2"><Input value={value} readOnly={!editable} onChange={(event) => onChange?.(event.target.value)} className="font-mono text-xs" /><Button type="button" variant="outline" title="Copy" onClick={() => copy(value)}><Copy size={14} /></Button></div>; }
function numberOrNull(value) { return value === "" ? null : Number(value); }

const READINESS_TONE = {
    pass: { dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400", label: "Ready" },
    warn: { dot: "bg-amber-500", text: "text-amber-700 dark:text-amber-400", label: "Check" },
    fail: { dot: "bg-red-500", text: "text-red-700 dark:text-red-400", label: "Blocked" },
    idle: { dot: "bg-slate-300", text: "text-slate-500", label: "Not set up" },
};

/**
 * Answers "why is nothing arriving?" in one place: the environment has to be
 * reachable and draining its queue before any channel can work at all, so
 * those checks come first and are the only ones that can block.
 */
function ReadinessPanel() {
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);

    const load = () => {
        setLoading(true);
        conversationsService
            .readiness()
            .then((response) => setReport(response.data?.data || null))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Could not run the readiness check."))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, []); // eslint-disable-line

    if (loading && !report) {
        return <div className="flex items-center gap-2 rounded-xl border border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-700"><LoaderCircle size={15} className="animate-spin" />Running readiness check…</div>;
    }

    if (!report) return null;

    const blocked = report.blocking_issues > 0;

    return (
        <section className={`rounded-xl border ${blocked ? "border-red-200 dark:border-red-800" : "border-slate-200 dark:border-slate-700"}`}>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Readiness</h3>
                    <p className="text-xs text-slate-500">
                        {blocked
                            ? `${report.blocking_issues} problem${report.blocking_issues > 1 ? "s" : ""} will stop messages from arriving.`
                            : "Environment looks fine. The “last received” column is the real proof Meta can reach you."}
                    </p>
                </div>
                <Button type="button" size="sm" variant="outline" className="gap-1.5" disabled={loading} onClick={load}>
                    <RefreshCw size={13} className={loading ? "animate-spin" : ""} />Re-check
                </Button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.environment.map((check) => (
                    <ReadinessRow key={check.key} status={check.status} title={check.label} detail={check.detail} why={check.why} fix={check.fix} />
                ))}
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                {report.channels.map((channel) => (
                    <ReadinessRow
                        key={channel.channel}
                        status={channel.status}
                        title={channel.label}
                        detail={channel.accounts === 0
                            ? "no account"
                            : `${channel.active_accounts}/${channel.accounts} active · last received ${channel.last_received_at ? formatDateTime(channel.last_received_at) : "never"}`}
                        why={channel.hint}
                    />
                ))}
            </div>

            {report.accounts.some((account) => account.hint) && (
                <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                    {report.accounts.filter((account) => account.hint).map((account) => (
                        <ReadinessRow
                            key={account.id}
                            status={account.token_ok && account.webhook_ok ? "pass" : "warn"}
                            title={`${account.label} (${account.channel_label})`}
                            detail={`token ${account.token_status} · webhook ${account.webhook_status}`}
                            why={account.hint}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}

function ReadinessRow({ status, title, detail, why, fix }) {
    const tone = READINESS_TONE[status] || READINESS_TONE.idle;

    return (
        <div className="flex items-start gap-3 px-4 py-3">
            <span className={`mt-1.5 size-2 shrink-0 rounded-full ${tone.dot}`} />
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{title}</p>
                    <span className="truncate text-xs text-slate-400">{detail}</span>
                </div>
                {why && <p className="mt-0.5 text-xs leading-5 text-slate-500">{why}</p>}
                {fix && <p className="mt-1 rounded bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">{fix}</p>}
            </div>
            <span className={`shrink-0 text-[11px] font-semibold ${tone.text}`}>{tone.label}</span>
        </div>
    );
}
