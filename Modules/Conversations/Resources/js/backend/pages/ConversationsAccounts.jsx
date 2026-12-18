import {
    CheckCircle2,
    Eye,
    EyeOff,
    Plug,
    Plus,
    RefreshCw,
    Star,
    Tag,
    Trash2,
    Users,
    XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import { Button } from "@backend/components/ui/button";
import { TableMoreButton } from "@backend/components/ui/buttons";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Input } from "@backend/components/ui/input";
import { Label } from "@backend/components/ui/label";
import { Switch } from "@backend/components/ui/switch";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import CommunicationAccountForm from "@backend/pages/settings/tabValues/communication/CommunicationAccountForm";
import {
    communicationAccountItems,
    communicationAccountService,
} from "@backend/pages/settings/tabValues/communication/communicationAccountService";
import { toastNotify } from "@backend/utils/toast";

import { CHANNELS, channelMeta, conversationsService } from "../services/conversationsService";
import ChannelEntryPointsModal from "./components/ChannelEntryPointsModal";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import MetaConnectModal from "./components/MetaConnectModal";

const STATUS_BADGE = {
    active: "border-emerald-200 bg-emerald-50 text-emerald-700",
    inactive: "border-slate-200 bg-slate-100 text-slate-500",
    invalid_token: "border-red-200 bg-red-50 text-red-700",
};

const EMPTY_FORM = {
    label: "",
    channel: "whatsapp",
    external_id: "",
    waba_id: "",
    display_phone_number: "",
    access_token: "",
    app_id: "",
    app_secret: "",
    api_version: "",
    is_default: false,
};

function ChannelBadge({ channel }) {
    const meta = channelMeta(channel);

    return (
        <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.color}`}
            title={meta.label}
        >
            {meta.label}
        </span>
    );
}

function AccountFormModal({ open, account, onClose, allowedChannels = CHANNELS }) {
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [visibleSecrets, setVisibleSecrets] = useState({
        access_token: false,
        app_secret: false,
    });
    const [revealingToken, setRevealingToken] = useState(false);

    useEffect(() => {
        if (open) {
            setForm(
                account
                    ? { ...EMPTY_FORM, ...account, access_token: "", app_secret: "" }
                    : { ...EMPTY_FORM, channel: allowedChannels[0]?.value || "messenger" }
            );
            setVisibleSecrets({ access_token: false, app_secret: false });
        }
    }, [open, account, allowedChannels]);

    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
    const channel = channelMeta(form.channel);
    const isWhatsApp = form.channel === "whatsapp";
    const isInstagram = channel.value === "instagram";

    const toggleAccessToken = async () => {
        if (visibleSecrets.access_token) {
            setVisibleSecrets((current) => ({ ...current, access_token: false }));
            return;
        }

        if (account && !form.access_token) {
            setRevealingToken(true);
            try {
                const response = await conversationsService.accounts.accessToken(account.id);
                setForm((current) => ({
                    ...current,
                    access_token: response.data?.data?.access_token || "",
                }));
            } catch (error) {
                toastNotify.error(
                    error.response?.data?.message || "Unable to reveal access token."
                );
                setRevealingToken(false);
                return;
            }
            setRevealingToken(false);
        }

        setVisibleSecrets((current) => ({ ...current, access_token: true }));
    };

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            if (account) {
                await conversationsService.accounts.update(account.id, form);
            } else {
                await conversationsService.accounts.create(form);
            }
            toastNotify.success(`Account ${account ? "updated" : "created"}.`);
            onClose(true);
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Save failed.");
        } finally {
            setSaving(false);
        }
    };

    if (isWhatsApp) {
        return (
            <Dialog open={open} onOpenChange={(value) => !value && onClose(false)}>
                {/* Inline width: module bundles ship no CSS, and the host build lacks sm:max-w-2xl. */}
                <DialogContent
                    className="max-h-[90vh] w-full overflow-y-auto"
                    style={{ maxWidth: "min(calc(100vw - 2rem), 48rem)" }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {account ? "Edit WhatsApp Account" : "Add Account"}
                        </DialogTitle>
                    </DialogHeader>
                    {!account ? (
                        <div>
                            <Label>
                                Channel <RequiredMark />
                            </Label>
                            <select
                                value={form.channel}
                                onChange={set("channel")}
                                className="mt-1.5 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-cDarkView"
                            >
                                {allowedChannels.map((item) => (
                                    <option key={item.value} value={item.value}>
                                        {item.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ) : null}
                    <CommunicationAccountForm
                        channel="whatsapp"
                        account={account}
                        onCancel={() => onClose(false)}
                        onSaved={() => onClose(true)}
                    />
                </DialogContent>
            </Dialog>
        );
    }

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose(false)}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{account ? "Edit Channel Account" : "Add Account"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} autoComplete="off" className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <Label>
                                Account Name <RequiredMark />
                            </Label>
                            <Input
                                value={form.label}
                                onChange={set("label")}
                                placeholder="Sales Line"
                                required
                            />
                        </div>
                        <div>
                            <Label>
                                Channel <RequiredMark />
                            </Label>
                            <select
                                value={form.channel}
                                onChange={set("channel")}
                                disabled={!!account}
                                title={
                                    account
                                        ? "A channel cannot be changed after the account is created."
                                        : undefined
                                }
                                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-cDarkView"
                            >
                                {allowedChannels.map((item) => (
                                    <option key={item.value} value={item.value}>
                                        {item.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <Label>
                                {channel.externalIdLabel} <RequiredMark />
                            </Label>
                            <Input
                                value={form.external_id}
                                onChange={set("external_id")}
                                required
                            />
                        </div>
                        {isInstagram && (
                            <div>
                                <Label>Linked Facebook Page ID</Label>
                                <Input
                                    value={form.waba_id}
                                    onChange={set("waba_id")}
                                    inputMode="numeric"
                                    placeholder="Page the account is connected to"
                                />
                            </div>
                        )}
                    </div>
                    <div>
                        <Label>
                            Access Token {!account && <RequiredMark />}{" "}
                            {account && (
                                <span className="text-xs text-slate-400">
                                    (leave blank to keep current)
                                </span>
                            )}
                        </Label>
                        <SecretInput
                            value={form.access_token}
                            visible={visibleSecrets.access_token}
                            onChange={set("access_token")}
                            onToggle={toggleAccessToken}
                            loading={revealingToken}
                            required={!account}
                            placeholder={
                                account
                                    ? "Enter only to replace the current token"
                                    : "Paste Meta access token"
                            }
                        />
                    </div>
                    <div>
                        <Label>App ID</Label>
                        <Input value={form.app_id} onChange={set("app_id")} />
                    </div>
                    <div>
                        <Label>
                            App Secret {!account && <RequiredMark />}{" "}
                            {account && (
                                <span className="text-xs text-slate-400">
                                    (leave blank to keep current)
                                </span>
                            )}
                        </Label>
                        <SecretInput
                            value={form.app_secret}
                            visible={visibleSecrets.app_secret}
                            onChange={set("app_secret")}
                            onToggle={() =>
                                setVisibleSecrets((current) => ({
                                    ...current,
                                    app_secret: !current.app_secret,
                                }))
                            }
                            placeholder={
                                account
                                    ? "Enter only to replace the current secret"
                                    : "Used to verify inbound webhooks"
                            }
                            required={!account}
                        />
                    </div>
                    <details className="rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60">
                        <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                            Advanced Meta settings{" "}
                            <span className="font-normal text-slate-400">(optional)</span>
                        </summary>
                        <div className="space-y-2 border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-cDarkView">
                            <Label>Graph API version override</Label>
                            <Input
                                value={form.api_version || ""}
                                onChange={set("api_version")}
                                placeholder="Use system default"
                                pattern="^v[0-9]+\.[0-9]+$"
                                title="Use a version such as v23.0, or leave blank for the system default."
                            />
                            <p className="text-xs leading-5 text-slate-500">
                                Keep the system default unless this account needs a tested Meta API
                                version override.
                            </p>
                        </div>
                    </details>
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-500 dark:bg-slate-800/60">
                        {isWhatsApp
                            ? "Use a System User token with whatsapp_business_messaging. Subscribe your app to the messages webhook field on the WhatsApp Business Account."
                            : isInstagram
                              ? "Use a Page access token with instagram_basic, instagram_manage_messages and pages_manage_metadata. Subscribe the linked Page to the messages and messaging_postbacks webhook fields, and turn on Connected Tools → Allow access to messages in the Instagram app."
                              : "Use a Page access token with pages_messaging and pages_manage_metadata. Subscribe the Page to the messages, messaging_postbacks, message_deliveries and message_reads webhook fields."}
                    </p>
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                        <div>
                            <p className="text-sm font-medium">Set as default account</p>
                            <p className="text-xs text-slate-500">
                                Used for notifications sent from other modules.
                            </p>
                        </div>
                        <Switch
                            checked={!!form.is_default}
                            onCheckedChange={(v) => setForm((f) => ({ ...f, is_default: v }))}
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onClose(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={saving}>
                            {saving ? "Saving…" : "Save Account"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function RequiredMark() {
    return (
        <span className="text-red-600" aria-hidden="true">
            *
        </span>
    );
}

function SecretInput({ visible, onToggle, loading = false, ...inputProps }) {
    const Icon = visible ? EyeOff : Eye;

    return (
        <div className="relative">
            <Input
                {...inputProps}
                type={visible ? "text" : "password"}
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                data-1p-ignore
                data-lpignore="true"
                className="pr-10 font-mono"
            />
            <button
                type="button"
                onClick={onToggle}
                disabled={loading}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label={visible ? "Hide value" : "Show value"}
                title={visible ? "Hide" : "Show"}
            >
                {loading ? <RefreshCw size={16} className="animate-spin" /> : <Icon size={16} />}
            </button>
        </div>
    );
}

function TeamsPanel() {
    const [teams, setTeams] = useState([]);
    const [name, setName] = useState("");
    const [loading, setLoading] = useState(true);

    const load = () =>
        conversationsService.teams
            .list()
            .then((res) => setTeams(res.data?.data || []))
            .finally(() => setLoading(false));

    useEffect(() => {
        load();
    }, []); // eslint-disable-line

    const createTeam = async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            await conversationsService.teams.create({ name: name.trim() });
            setName("");
            toastNotify.success("Team created.");
            load();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to create team.");
        }
    };

    const deleteTeam = async (team) => {
        try {
            await conversationsService.teams.destroy(team.id);
            toastNotify.success("Team deleted.");
            load();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to delete team.");
        }
    };

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-cDarkView">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <Users size={16} />
                Teams
            </div>
            <form onSubmit={createTeam} className="mb-3 flex gap-2">
                <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="New team name"
                    className="h-9"
                />
                <Button type="submit" size="sm" className="gap-1">
                    <Plus size={14} />
                    Add
                </Button>
            </form>
            {!loading && teams.length === 0 && (
                <p className="text-sm text-slate-400">No teams yet.</p>
            )}
            <div className="flex flex-wrap gap-2">
                {teams.map((team) => (
                    <span
                        key={team.id}
                        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                        {team.name}
                        <button
                            type="button"
                            onClick={() => deleteTeam(team)}
                            className="text-slate-400 hover:text-red-600"
                        >
                            <Trash2 size={12} />
                        </button>
                    </span>
                ))}
            </div>
        </div>
    );
}

const LABEL_COLORS = ["#64748b", "#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed"];

function LabelsPanel() {
    const [labels, setLabels] = useState([]);
    const [name, setName] = useState("");
    const [color, setColor] = useState(LABEL_COLORS[0]);
    const [loading, setLoading] = useState(true);

    const load = () =>
        conversationsService.labels
            .list()
            .then((res) => setLabels(res.data?.data || []))
            .finally(() => setLoading(false));

    useEffect(() => {
        load();
    }, []); // eslint-disable-line

    const createLabel = async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            await conversationsService.labels.create({ name: name.trim(), color });
            setName("");
            toastNotify.success("Label created.");
            load();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to create label.");
        }
    };

    const deleteLabel = async (label) => {
        try {
            await conversationsService.labels.destroy(label.id);
            toastNotify.success("Label removed.");
            load();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to remove label.");
        }
    };

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-cDarkView">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <Tag size={16} />
                Labels
            </div>
            <form onSubmit={createLabel} className="mb-3 flex gap-2">
                <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="New label name"
                    className="h-9"
                />
                <div className="flex items-center gap-1">
                    {LABEL_COLORS.map((c) => (
                        <button
                            key={c}
                            type="button"
                            onClick={() => setColor(c)}
                            className={`h-6 w-6 rounded-full ${color === c ? "ring-2 ring-offset-1 ring-cPrimary500" : ""}`}
                            style={{ backgroundColor: c }}
                        />
                    ))}
                </div>
                <Button type="submit" size="sm" className="gap-1">
                    <Plus size={14} />
                    Add
                </Button>
            </form>
            {!loading && labels.length === 0 && (
                <p className="text-sm text-slate-400">No labels yet.</p>
            )}
            <div className="flex flex-wrap gap-2">
                {labels.map((label) => (
                    <span
                        key={label.id}
                        className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
                        style={{
                            borderColor: `${label.color}55`,
                            backgroundColor: `${label.color}14`,
                            color: label.color,
                        }}
                    >
                        {label.name}
                        <button
                            type="button"
                            onClick={() => deleteLabel(label)}
                            className="opacity-60 hover:opacity-100"
                        >
                            <Trash2 size={12} />
                        </button>
                    </span>
                ))}
            </div>
        </div>
    );
}

export default function ConversationsAccounts({ embedded = false }) {
    const can = useCan();
    const canCreate = can("conversations-channels-create");
    const canEdit = can("conversations-channels-edit");
    const canDelete = can("conversations-channels-delete");
    const confirmModal = useConfirmAlertModalHook();
    const [items, setItems] = useState([]);
    const [whatsappAccounts, setWhatsAppAccounts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [testing, setTesting] = useState(null);
    const [verifying, setVerifying] = useState(null);
    const [modal, setModal] = useState({ open: false, account: null });
    const [entryPoints, setEntryPoints] = useState({ open: false, account: null });
    const [metaConnectOpen, setMetaConnectOpen] = useState(false);
    const allowedChannels = CHANNELS;
    const visibleItems = [
        ...whatsappAccounts.map((account) => {
            const linkedAccount = items.find(
                (item) =>
                    item.channel === "whatsapp" &&
                    String(item.external_id) === String(account.settings?.phone_number_id)
            );

            return {
                ...(linkedAccount || {}),
                id: `communication-${account.id}`,
                label: account.label,
                channel: "whatsapp",
                external_id: account.settings?.phone_number_id || "",
                display_phone_number: account.settings?.display_phone_number || "",
                status: !account.is_active
                    ? "inactive"
                    : account.is_verified
                      ? "active"
                      : account.health_status === "failed"
                        ? "invalid_token"
                        : "inactive",
                is_default: account.is_default_transactional,
                last_verified_at: account.last_tested_at,
                communicationAccount: account,
                linkedAccount,
            };
        }),
        ...items.filter((account) => account.channel !== "whatsapp"),
    ];

    const fetchItems = async () => {
        setLoading(true);
        try {
            const [conversationResponse, communicationResponse] = await Promise.all([
                conversationsService.accounts.list(),
                communicationAccountService.list("whatsapp"),
            ]);
            setItems(conversationResponse.data?.data?.items || []);
            setWhatsAppAccounts(communicationAccountItems(communicationResponse));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchItems();
    }, []); // eslint-disable-line

    const testConnection = async (account) => {
        if (!canEdit) return;
        setTesting(account.id);
        try {
            const res = account.communicationAccount
                ? await communicationAccountService.test(account.communicationAccount.id)
                : await conversationsService.accounts.testConnection(account.id);
            toastNotify.success(res.data?.message || "Connection verified.");
            fetchItems();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Connection failed.");
            fetchItems();
        } finally {
            setTesting(null);
        }
    };

    const deleteAccount = async (account) => {
        if (!canDelete) return;
        const ok = await confirmModal.configAlertModal({
            title: "Delete Account",
            message: `Delete "${account.label}"? This cannot be undone.`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });
        if (!ok) return;
        try {
            if (account.communicationAccount) {
                await communicationAccountService.destroy(account.communicationAccount.id);
            } else {
                await conversationsService.accounts.destroy(account.id);
            }
            toastNotify.success("Account deleted.");
            fetchItems();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Delete failed.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const verifyWebhook = async (account) => {
        if (!canEdit) return;
        const targetAccount = account.linkedAccount || account;
        setVerifying(account.id);
        try {
            const res = await conversationsService.accounts.verifyWebhook(targetAccount.id);
            toastNotify.success(res.data?.message || "Webhook verified.");
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Webhook verification failed.");
        } finally {
            setVerifying(null);
            fetchItems();
        }
    };

    const closeModal = (saved) => {
        setModal({ open: false, account: null });
        if (saved) fetchItems();
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    {embedded ? (
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                            Channel Accounts
                        </h2>
                    ) : (
                        <h1 className="text-2xl font-semibold">Channel Accounts</h1>
                    )}
                    <p className="text-sm text-slate-500">
                        Manage WhatsApp, Messenger, and Instagram accounts used by the shared inbox.
                        Accounts are stored centrally and can be reused by other modules.
                    </p>
                    <Link
                        to="/admin/settings?tab=communication"
                        className="mt-1 inline-flex text-xs font-semibold text-cPrimary600 hover:underline"
                    >
                        Open shared Communication settings
                    </Link>
                </div>
                {canCreate ? (
                    <div className="flex gap-2">
                        <Button className="gap-2" onClick={() => setMetaConnectOpen(true)}>
                            <Plug size={16} />
                            Connect with Facebook
                        </Button>
                        <Button
                            variant="outline"
                            className="gap-2"
                            onClick={() => setModal({ open: true, account: null })}
                        >
                            <Plus size={16} />
                            Add Manually
                        </Button>
                    </div>
                ) : null}
            </div>

            {embedded &&
                !loading &&
                items.some((account) => account.webhook_status !== "verified") && (
                    <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800 dark:bg-amber-900/15 dark:text-amber-200">
                        <div>
                            <p className="font-semibold">Webhook setup is incomplete</p>
                            <p className="mt-0.5 text-xs">
                                Configure the callback and verify every connected account to receive
                                customer messages.
                            </p>
                        </div>
                        <Link to="?tab=security" className="shrink-0">
                            <Button type="button" size="sm" variant="outline">
                                Open Webhook Setup
                            </Button>
                        </Link>
                    </div>
                )}

            <DataTable
                columns={[
                    { label: "Account", width: "260px" },
                    { label: "Channel", width: "150px" },
                    { label: "Account ID" },
                    { label: "Health", width: "190px" },
                    { label: "Default", width: "90px" },
                    { label: "Last Verified", width: "160px" },
                    { label: "Actions", width: "140px", className: "text-center" },
                ]}
                data={visibleItems}
                loading={loading}
                notFoundMessage="No channel accounts configured yet."
                renderRow={(item) => (
                    <DataTableRow key={item.id}>
                        <DataTableCell>
                            <p className="font-medium text-slate-900 dark:text-white">
                                {item.label}
                            </p>
                            <p className="text-xs text-slate-400">
                                {item.display_phone_number || "—"}
                            </p>
                        </DataTableCell>
                        <DataTableCell>
                            <ChannelBadge channel={item.channel} />
                        </DataTableCell>
                        <DataTableCell className="font-mono text-xs text-slate-500">
                            {item.external_id}
                        </DataTableCell>
                        <DataTableCell>
                            <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[item.status] || STATUS_BADGE.inactive}`}
                            >
                                {item.status === "active" ? (
                                    <CheckCircle2 size={12} />
                                ) : (
                                    <XCircle size={12} />
                                )}
                                {item.status === "invalid_token" ? "Invalid Token" : item.status}
                            </span>
                            <p
                                className={`mt-1 text-xs ${item.webhook_status === "verified" ? "text-emerald-600" : "text-slate-400"}`}
                            >
                                Webhook: {item.webhook_status || "unverified"}
                            </p>
                        </DataTableCell>
                        <DataTableCell>
                            {item.is_default && (
                                <Star size={16} className="fill-amber-400 text-amber-400" />
                            )}
                        </DataTableCell>
                        <DataTableCell className="text-xs text-slate-500">
                            {item.last_verified_at
                                ? formatDateTime(item.last_verified_at)
                                : "Never"}
                        </DataTableCell>
                        <DataTableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5">
                                {canEdit ? (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="gap-1"
                                        disabled={testing === item.id}
                                        onClick={() => testConnection(item)}
                                    >
                                        <Plug size={13} />
                                        {testing === item.id ? "Testing…" : "Test"}
                                    </Button>
                                ) : null}
                                {canEdit || canDelete ? (
                                    <CommonListDropdown
                                        button={<TableMoreButton title="More actions" />}
                                        position="bottom"
                                        width="w-[160px]"
                                        items={[
                                            canEdit
                                                ? {
                                                      label:
                                                          verifying === item.id
                                                              ? "Verifying webhook…"
                                                              : "Verify webhook",
                                                      onClick: () => verifyWebhook(item),
                                                      disabled:
                                                          verifying === item.id ||
                                                          (Boolean(item.communicationAccount) &&
                                                              !item.linkedAccount),
                                                  }
                                                : null,
                                            ...(canEdit &&
                                            channelMeta(item.channel).supportsEntryPoints
                                                ? [
                                                      {
                                                          label: "Entry points",
                                                          onClick: () =>
                                                              setEntryPoints({
                                                                  open: true,
                                                                  account: item,
                                                              }),
                                                      },
                                                  ]
                                                : []),
                                            canEdit
                                                ? {
                                                      label: "Edit account",
                                                      onClick: () =>
                                                          setModal({
                                                              open: true,
                                                              account:
                                                                  item.communicationAccount || item,
                                                          }),
                                                  }
                                                : null,
                                            canDelete
                                                ? {
                                                      label: "Delete account",
                                                      onClick: () => deleteAccount(item),
                                                      isRed: true,
                                                  }
                                                : null,
                                        ].filter(Boolean)}
                                    />
                                ) : null}
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
            />

            {canCreate || canEdit ? (
                <AccountFormModal
                    open={modal.open}
                    account={modal.account}
                    onClose={closeModal}
                    allowedChannels={allowedChannels}
                />
            ) : null}
            {canCreate ? (
                <MetaConnectModal
                    open={metaConnectOpen}
                    onClose={(connected) => {
                        setMetaConnectOpen(false);
                        if (connected) fetchItems();
                    }}
                />
            ) : null}
            {canEdit ? (
                <ChannelEntryPointsModal
                    open={entryPoints.open}
                    account={entryPoints.account}
                    onClose={() => setEntryPoints({ open: false, account: null })}
                />
            ) : null}
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
