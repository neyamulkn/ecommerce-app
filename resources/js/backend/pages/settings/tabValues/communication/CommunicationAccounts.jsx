import {
    CheckCircle2,
    Mail,
    MessageSquare,
    Pencil,
    Plus,
    RefreshCw,
    Star,
    Trash2,
} from "lucide-react";
import { useState } from "react";

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@backend/components/ui/dialog";
import { useAuth } from "@backend/contexts/AuthContext";
import { toastNotify } from "@backend/utils/toast";

import CommunicationAccountForm, { CommunicationAccountDialog } from "./CommunicationAccountForm";
import { communicationAccountService } from "./communicationAccountService";
import { providerLabel, useCommunicationProviders } from "./useCommunicationProviders";
import WhatsAppTemplateManager from "./WhatsAppTemplateManager";

const actionClass =
    "inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const FALLBACK_SENDER = "project-default";

const channelCopy = {
    email: [
        "Email sender accounts",
        "Use your mailbox (Gmail, Outlook, ...) or an email service. If the default account fails, the next one is tried.",
    ],
    sms: [
        "SMS sender accounts",
        "Use a global SMS provider or your local SMS gateway. If the default account fails, the next one is tried.",
    ],
    whatsapp: [
        "WhatsApp accounts",
        "WhatsApp accounts are shared with Conversations, so the inbox and campaigns use the same Meta connection.",
    ],
};

export default function CommunicationAccounts({
    channel,
    accounts,
    refresh,
    fallbackConfigured = false,
}) {
    const [modal, setModal] = useState({ open: false, account: null });
    const [busy, setBusy] = useState(null);
    const { user } = useAuth();
    const [testOpen, setTestOpen] = useState(false);
    const [testAccountId, setTestAccountId] = useState("");
    const [testEmail, setTestEmail] = useState("");
    const [sendingTest, setSendingTest] = useState(false);
    const { providers } = useCommunicationProviders(channel);
    const isSms = channel === "sms";
    const testLabel = isSms ? "SMS" : "email";
    const activeAccounts = accounts.filter((account) => account.is_active);
    const testSenderCount = activeAccounts.length + (fallbackConfigured && !isSms ? 1 : 0);
    const openTest = () => {
        const account =
            activeAccounts.find((item) => item.is_default_transactional) || activeAccounts[0];
        setTestAccountId(
            String(account?.id || (fallbackConfigured && !isSms ? FALLBACK_SENDER : ""))
        );
        setTestEmail(
            isSms ? user?.phone || user?.data?.phone || "" : user?.email || user?.data?.email || ""
        );
        setTestOpen(true);
    };
    const sendTest = async (event) => {
        event.preventDefault();
        setSendingTest(true);
        try {
            if (isSms) {
                await communicationAccountService.sendTestSms(testAccountId, testEmail);
                toastNotify.success("Test SMS sent. It may take a minute to arrive.");
            } else {
                if (testAccountId === FALLBACK_SENDER) {
                    await communicationAccountService.sendFallbackTestEmail(testEmail);
                } else {
                    await communicationAccountService.sendTestEmail(testAccountId, testEmail);
                }
                toastNotify.success("Test email sent. Check your inbox and spam folder.");
            }
            setTestOpen(false);
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || `Could not send the test ${testLabel}.`
            );
        } finally {
            setSendingTest(false);
        }
        await refresh();
    };
    const copy = channelCopy[channel];

    const closeModal = () => setModal({ open: false, account: null });
    const saved = async () => {
        closeModal();
        await refresh();
    };

    const act = async (key, request, success) => {
        setBusy(key);
        try {
            await request();
            toastNotify.success(success);
            await refresh();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Action failed.");
        } finally {
            setBusy(null);
        }
    };

    const remove = (account) => {
        if (!window.confirm(`Delete "${account.label}"? Existing delivery history will be kept.`)) {
            return;
        }

        act(
            `delete-${account.id}`,
            () => communicationAccountService.destroy(account.id),
            "Sender account deleted."
        );
    };

    return (
        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h3 className="text-base font-semibold text-slate-950">{copy[0]}</h3>
                    <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">{copy[1]}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    {(channel === "email" || isSms) && testSenderCount > 0 ? (
                        <button
                            type="button"
                            title={`Send a test ${testLabel}`}
                            onClick={openTest}
                            className={`${actionClass} h-10`}
                        >
                            {isSms ? (
                                <MessageSquare className="size-4" />
                            ) : (
                                <Mail className="size-4" />
                            )}{" "}
                            Send test {testLabel}
                        </button>
                    ) : null}
                    {accounts.length > 0 || (channel === "email" && fallbackConfigured) ? (
                        <button
                            type="button"
                            onClick={() => setModal({ open: true, account: null })}
                            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-medium text-white"
                        >
                            <Plus className="size-4" />
                            Add Account
                        </button>
                    ) : null}
                </div>
            </div>

            {channel === "email" && fallbackConfigured ? <ProjectDefaultMailCard /> : null}

            {accounts.length === 0 &&
            channel === "email" &&
            fallbackConfigured ? null : accounts.length <= 1 ? (
                <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <CommunicationAccountForm
                        inline
                        channel={channel}
                        account={accounts[0] || null}
                        onSaved={refresh}
                    />
                </div>
            ) : (
                <div className="mt-4 space-y-3">
                    {accounts.map((account) => (
                        <AccountCard
                            key={account.id}
                            account={account}
                            providerName={providerLabel(providers, account.provider)}
                            busy={busy}
                            edit={() => setModal({ open: true, account })}
                            test={() =>
                                act(
                                    `test-${account.id}`,
                                    () => communicationAccountService.test(account.id),
                                    "Connection verified."
                                )
                            }
                            makeDefault={(usage) =>
                                act(
                                    `default-${usage}-${account.id}`,
                                    () =>
                                        communicationAccountService.makeDefault(account.id, usage),
                                    `${usage === "marketing" ? "Marketing" : "Transactional"} default updated.`
                                )
                            }
                            remove={() => remove(account)}
                        />
                    ))}
                </div>
            )}

            <CommunicationAccountDialog
                open={modal.open}
                channel={channel}
                account={modal.account}
                onClose={closeModal}
                onSaved={saved}
            />
            <Dialog open={testOpen} onOpenChange={(open) => !sendingTest && setTestOpen(open)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Send test {testLabel}</DialogTitle>
                        <DialogDescription>
                            Send a real {testLabel} using your selected sender account.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={sendTest} className="space-y-4">
                        {testSenderCount > 1 ? (
                            <label className="block space-y-1.5 text-sm font-medium">
                                <span>Sender account</span>
                                <select
                                    required
                                    disabled={sendingTest}
                                    value={testAccountId}
                                    onChange={(event) => setTestAccountId(event.target.value)}
                                    className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3"
                                >
                                    {fallbackConfigured && !isSms ? (
                                        <option value={FALLBACK_SENDER}>
                                            Server email fallback (.env)
                                        </option>
                                    ) : null}
                                    {activeAccounts.map((account) => (
                                        <option key={account.id} value={account.id}>
                                            {account.label}
                                            {account.is_default_transactional
                                                ? " (System default)"
                                                : ""}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ) : (
                            <p className="text-sm text-slate-500">
                                Sender:{" "}
                                {testAccountId === FALLBACK_SENDER
                                    ? "Server email fallback (.env)"
                                    : activeAccounts[0]?.label}
                            </p>
                        )}
                        <label className="block space-y-1.5 text-sm font-medium">
                            <span>{isSms ? "Recipient phone number" : "Recipient email"}</span>
                            <input
                                type={isSms ? "tel" : "email"}
                                required
                                maxLength={254}
                                disabled={sendingTest}
                                value={testEmail}
                                placeholder={isSms ? "+14155550123" : undefined}
                                onChange={(event) => setTestEmail(event.target.value)}
                                className="h-11 w-full rounded-lg border border-slate-200 px-3"
                            />
                        </label>
                        <p className="text-xs text-slate-500">
                            {isSms
                                ? "Use international format with the country code. Your provider may charge for this message."
                                : "Sending successfully does not guarantee inbox delivery. Check spam too."}
                        </p>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={sendingTest}
                                onClick={() => setTestOpen(false)}
                                className={actionClass}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={sendingTest || !testAccountId}
                                className="h-10 rounded-lg bg-cPrimary600 px-4 text-sm font-medium text-white disabled:opacity-50"
                            >
                                {sendingTest ? "Sending..." : `Send test ${testLabel}`}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
            {channel === "whatsapp" ? (
                <WhatsAppTemplateManager accounts={accounts} onAccountsChanged={refresh} />
            ) : null}
        </section>
    );
}

function ProjectDefaultMailCard() {
    return (
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-slate-900">Server email fallback</p>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Ready
                </span>
                <DefaultBadge label="Automatic fallback" />
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600">
                A server-managed mail connection is available from the project environment (.env).
                Add a sender account and make it the System default to use it instead. Server
                credentials remain protected and cannot be edited here.
            </p>
        </div>
    );
}

function AccountCard({ account, providerName, busy, edit, test, makeDefault, remove }) {
    const healthClass =
        account.health_status === "healthy"
            ? "bg-emerald-50 text-emerald-700"
            : account.health_status === "failed"
              ? "bg-red-50 text-red-700"
              : "bg-amber-50 text-amber-700";
    const operationalDefault =
        account.channel === "whatsapp" ? "Conversations default" : "System default";
    const operationalAction =
        account.channel === "whatsapp" ? "Use for Conversations" : "Use as System default";

    return (
        <div className="rounded-lg border border-slate-200 p-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">{account.label}</p>
                        <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${healthClass}`}
                        >
                            {account.health_status}
                        </span>
                        {account.managed_by_conversations ? (
                            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                                Shared with Conversations
                            </span>
                        ) : null}
                        {!account.is_active ? (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                                Inactive
                            </span>
                        ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                        {providerName}
                        {account.daily_limit ? ` · ${account.daily_limit}/day` : ""}
                        {account.hourly_limit ? ` · ${account.hourly_limit}/hour` : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {account.is_default_transactional ? (
                            <DefaultBadge label={operationalDefault} />
                        ) : null}
                        {account.marketing_enabled && account.is_default_marketing ? (
                            <DefaultBadge label="Marketing default" />
                        ) : null}
                    </div>
                    {account.last_error ? (
                        <p className="mt-2 line-clamp-2 text-xs text-red-600">
                            {account.last_error}
                        </p>
                    ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        disabled={busy}
                        onClick={test}
                        title="Check this account's credentials with the provider"
                        className={actionClass}
                    >
                        <RefreshCw
                            className={`size-3.5 ${busy === `test-${account.id}` ? "animate-spin" : ""}`}
                        />
                        Test
                    </button>
                    {!account.is_default_transactional ? (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => makeDefault("transactional")}
                            className={actionClass}
                        >
                            <Star className="size-3.5" />
                            {operationalAction}
                        </button>
                    ) : null}
                    {account.marketing_enabled && !account.is_default_marketing ? (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => makeDefault("marketing")}
                            className={actionClass}
                        >
                            <Star className="size-3.5" />
                            Use as Marketing default
                        </button>
                    ) : null}
                    <button type="button" disabled={busy} onClick={edit} className={actionClass}>
                        <Pencil className="size-3.5" />
                        Edit
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={remove}
                        className={`${actionClass} text-red-600`}
                    >
                        <Trash2 className="size-3.5" />
                        Delete
                    </button>
                </div>
            </div>
        </div>
    );
}

function DefaultBadge({ label }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
            <CheckCircle2 className="size-3" />
            {label}
        </span>
    );
}
