import { CheckCircle2, CircleAlert, ExternalLink, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";

import { toastNotify } from "@backend/utils/toast";

import { communicationAccountService } from "./communicationAccountService";
import { providerDefaults, useCommunicationProviders } from "./useCommunicationProviders";

const inputClass =
    "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-100";
// Kept when switching email provider, so the sender does not have to be typed again.
const EMAIL_SENDER_KEYS = ["from_address", "from_name", "reply_to"];

function emptyForm(channel) {
    return {
        label: "",
        channel,
        provider: channel === "email" ? "smtp" : channel === "sms" ? "twilio" : "meta_cloud",
        is_active: true,
        priority: 100,
        hourly_limit: "",
        daily_limit: "",
        settings: {},
        credentials: {},
    };
}

function formFromAccount(channel, account) {
    if (!account) return emptyForm(channel);

    return {
        label: account.label,
        channel: account.channel,
        provider: account.provider,
        is_active: account.is_active,
        priority: account.priority || 100,
        hourly_limit: account.hourly_limit || "",
        daily_limit: account.daily_limit || "",
        settings: { ...emptyForm(channel).settings, ...(account.settings || {}) },
        credentials: {},
    };
}

export default function CommunicationAccountForm({
    channel,
    account = null,
    inline = false,
    onSaved,
    onCancel,
}) {
    const [form, setForm] = useState(() => formFromAccount(channel, account));
    const [saving, setSaving] = useState(false);
    const { providers, loading: providersLoading } = useCommunicationProviders(channel);
    const provider = providers.find((item) => item.key === form.provider);

    useEffect(() => {
        setForm(formFromAccount(channel, account));
    }, [account, channel]);

    // Fill in the provider's default values (port, region, ...) once the catalog arrives.
    useEffect(() => {
        if (!provider) return;
        setForm((current) => ({
            ...current,
            settings: { ...providerDefaults(provider), ...current.settings },
        }));
    }, [provider]);

    const changeProvider = (key) => {
        const next = providers.find((item) => item.key === key);
        setForm((current) => ({
            ...current,
            provider: key,
            settings: {
                ...providerDefaults(next),
                ...(channel === "email"
                    ? Object.fromEntries(
                          EMAIL_SENDER_KEYS.filter((name) => current.settings[name]).map((name) => [
                              name,
                              current.settings[name],
                          ])
                      )
                    : {}),
            },
            credentials: {},
        }));
    };

    const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const setSetting = (key, value) =>
        setForm((current) => {
            const settings = { ...current.settings, [key]: value };
            // Mailboxes (Gmail, Outlook, ...) send from the address they sign in with.
            const from = current.settings.from_address;
            if (
                channel === "email" &&
                key === "username" &&
                String(value).includes("@") &&
                (!from || from === current.settings.username)
            ) {
                settings.from_address = value;
            }

            return { ...current, settings };
        });
    const setCredential = (key, value) =>
        setForm((current) => ({
            ...current,
            credentials: { ...current.credentials, [key]: value },
        }));

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);

        const payload = {
            ...form,
            priority: Number(form.priority || 100),
            hourly_limit: form.hourly_limit === "" ? null : Number(form.hourly_limit),
            daily_limit: form.daily_limit === "" ? null : Number(form.daily_limit),
        };

        let saved;
        try {
            const response = account
                ? await communicationAccountService.update(account.id, payload)
                : await communicationAccountService.create(payload);
            saved = response.data?.data;
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Could not save the sender account."
            );
            setSaving(false);
            return;
        }

        // Check the connection straight away, so a wrong key shows up now, not on the first send.
        if (channel !== "whatsapp" && saved?.id) {
            try {
                await communicationAccountService.test(saved.id);
                toastNotify.success("Saved and connected.");
            } catch (error) {
                toastNotify.error(
                    `Saved, but the connection test failed: ${error.response?.data?.message || "check the details."}`
                );
            }
        } else {
            toastNotify.success(`Sender account ${account ? "updated" : "created"}.`);
        }

        setSaving(false);
        await onSaved?.(saved);
    };

    return (
        <form
            onSubmit={submit}
            autoComplete="off"
            className={`space-y-5 bg-white ${inline ? "p-5" : ""}`}
        >
            {account && channel !== "whatsapp" ? (
                <ConnectionStatus account={account} onTested={onSaved} />
            ) : null}

            <Field label="Account name" required>
                <input
                    className={inputClass}
                    value={form.label}
                    onChange={(event) => set("label", event.target.value)}
                    placeholder="Primary sender"
                    required
                />
            </Field>

            {channel === "whatsapp" ? (
                <WhatsAppFields
                    account={account}
                    form={form}
                    setSetting={setSetting}
                    setCredential={setCredential}
                />
            ) : (
                <ProviderFields
                    providers={providers}
                    loading={providersLoading}
                    provider={provider}
                    account={account}
                    form={form}
                    changeProvider={changeProvider}
                    setSetting={setSetting}
                    setCredential={setCredential}
                />
            )}

            <details className="rounded-lg border border-slate-200 bg-slate-50">
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-700">
                    Advanced sending limits{" "}
                    <span className="font-normal text-slate-400">(optional)</span>
                </summary>
                <div className="grid gap-4 border-t border-slate-200 bg-white p-4 sm:grid-cols-2">
                    <Field label="Hourly limit">
                        <input
                            type="number"
                            min="1"
                            className={inputClass}
                            value={form.hourly_limit}
                            onChange={(event) => set("hourly_limit", event.target.value)}
                            placeholder="Provider default"
                        />
                    </Field>
                    <Field label="Daily limit">
                        <input
                            type="number"
                            min="1"
                            className={inputClass}
                            value={form.daily_limit}
                            onChange={(event) => set("daily_limit", event.target.value)}
                            placeholder="Provider default"
                        />
                    </Field>
                    <p className="text-xs leading-5 text-slate-500 sm:col-span-2">
                        Use only when you want a stricter safety or spending cap than your provider.
                        Auto-routing skips an account after its limit is reached.
                    </p>
                </div>
            </details>

            {account ? (
                <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <span>
                        <span className="block text-sm font-medium text-slate-800">
                            Active account
                        </span>
                        <span className="block text-xs text-slate-500">
                            Inactive accounts are never selected for delivery.
                        </span>
                    </span>
                    <input
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(event) => set("is_active", event.target.checked)}
                        className="size-4"
                    />
                </label>
            ) : null}

            <div className="flex justify-end gap-2 border-t pt-4">
                {onCancel ? (
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={saving}
                        className="h-10 rounded-md border border-slate-200 px-4 text-sm font-medium"
                    >
                        Cancel
                    </button>
                ) : null}
                <button
                    type="submit"
                    disabled={saving || (channel !== "whatsapp" && !provider)}
                    className="h-10 rounded-md bg-slate-950 px-5 text-sm font-medium text-white disabled:opacity-60"
                >
                    {saving
                        ? "Saving…"
                        : inline
                          ? account
                              ? "Save Changes"
                              : "Save First Account"
                          : "Save Account"}
                </button>
            </div>
        </form>
    );
}

export function CommunicationAccountDialog({ open, channel, account = null, onClose, onSaved }) {
    if (!open) return null;

    const channelLabel = channel === "email" ? "email" : channel === "sms" ? "SMS" : "WhatsApp";
    const title = `${account ? "Edit" : "Add"} ${channelLabel} account`;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
            onMouseDown={(event) => event.target === event.currentTarget && onClose()}
        >
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl">
                <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
                    <div>
                        <h3 className="text-base font-semibold text-slate-950">{title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                            This shared account can be used wherever the channel is available.
                            Secrets are encrypted and never returned.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
                    >
                        <X className="size-4" />
                    </button>
                </div>
                <div className="p-5">
                    <CommunicationAccountForm
                        channel={channel}
                        account={account}
                        onCancel={onClose}
                        onSaved={onSaved}
                    />
                </div>
            </div>
        </div>
    );
}

function WhatsAppFields({ account, form, setSetting, setCredential }) {
    return (
        <>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Phone Number ID" required>
                    <input
                        className={inputClass}
                        value={form.settings.phone_number_id || ""}
                        onChange={(event) => setSetting("phone_number_id", event.target.value)}
                        required
                    />
                </Field>
                <Field label="Business Account ID" required>
                    <input
                        className={inputClass}
                        value={form.settings.business_account_id || ""}
                        onChange={(event) => setSetting("business_account_id", event.target.value)}
                        required
                    />
                </Field>
                <Field label="Display phone number">
                    <input
                        className={inputClass}
                        value={form.settings.display_phone_number || ""}
                        onChange={(event) => setSetting("display_phone_number", event.target.value)}
                        placeholder="e.g. +1 555 123 4567"
                    />
                </Field>
                <Field
                    label={`Access token${account ? " (leave blank to keep)" : ""}`}
                    required={!account}
                >
                    <input
                        type="password"
                        autoComplete="new-password"
                        autoCapitalize="none"
                        spellCheck={false}
                        data-1p-ignore
                        data-lpignore="true"
                        className={inputClass}
                        value={form.credentials.access_token || ""}
                        onChange={(event) => setCredential("access_token", event.target.value)}
                        required={!account}
                    />
                </Field>
                <Field
                    label={`Meta App Secret${account ? " (leave blank to keep)" : ""}`}
                    required={!account}
                >
                    <input
                        type="password"
                        autoComplete="new-password"
                        autoCapitalize="none"
                        spellCheck={false}
                        data-1p-ignore
                        data-lpignore="true"
                        className={inputClass}
                        value={form.credentials.app_secret || ""}
                        onChange={(event) => setCredential("app_secret", event.target.value)}
                        required={!account}
                    />
                </Field>
                <Field label="Meta App ID">
                    <input
                        className={inputClass}
                        value={form.settings.app_id || ""}
                        onChange={(event) => setSetting("app_id", event.target.value)}
                    />
                </Field>
            </div>

            <details className="rounded-lg border border-slate-200 bg-slate-50">
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-700">
                    Advanced Meta settings{" "}
                    <span className="font-normal text-slate-400">(optional)</span>
                </summary>
                <div className="grid gap-4 border-t border-slate-200 bg-white p-4">
                    <Field label="Graph API version override">
                        <input
                            className={inputClass}
                            value={form.settings.api_version || ""}
                            onChange={(event) => setSetting("api_version", event.target.value)}
                            placeholder="Use system default"
                            pattern="^v[0-9]+\.[0-9]+$"
                            title="Use a version such as v23.0, or leave blank for the system default."
                        />
                    </Field>
                    <p className="text-xs leading-5 text-slate-500">
                        Leave this blank for the system default. Override it only when Meta requires
                        a tested account-specific Graph API version, for example v23.0.
                    </p>
                </div>
            </details>
        </>
    );
}

function ProviderFields({
    providers,
    loading,
    provider,
    account,
    form,
    changeProvider,
    setSetting,
    setCredential,
}) {
    if (loading) {
        return <p className="text-sm text-slate-500">Loading providers…</p>;
    }

    if (!provider) {
        return (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                This provider is not available. Choose another provider.
            </p>
        );
    }

    // On edit, a saved secret of the same provider can be left blank to keep it.
    const keepsSecret = (key) =>
        Boolean(account) &&
        account.provider === form.provider &&
        (account.configured_secrets || []).includes(key);
    const visible = provider.fields.filter((field) =>
        Object.entries(field.show_when || {}).every(
            ([key, value]) => (form.settings[key] ?? defaultOf(provider, key)) === value
        )
    );
    const preset = provider.presets?.find((item) => item.key === form.settings.preset);
    const renderField = (field) => {
        const kept = field.secret && keepsSecret(field.key);
        const values = field.secret ? form.credentials : form.settings;

        return (
            <div
                key={`${form.provider}-${field.key}`}
                className={field.type === "textarea" ? "sm:col-span-2" : ""}
            >
                <Field
                    label={`${field.label}${kept ? " (leave blank to keep)" : ""}`}
                    required={field.required && !kept}
                >
                    <FieldInput
                        field={field}
                        value={values[field.key]}
                        required={field.required && !kept}
                        onChange={(value) =>
                            field.secret
                                ? setCredential(field.key, value)
                                : setSetting(field.key, value)
                        }
                    />
                    {field.help ? (
                        <span className="text-xs leading-5 text-slate-500">{field.help}</span>
                    ) : null}
                </Field>
            </div>
        );
    };
    const basicFields = visible.filter((field) => !field.advanced);
    const advancedFields = visible.filter((field) => field.advanced);

    return (
        <div className="space-y-4">
            <ServicePicker
                providers={providers}
                form={form}
                changeProvider={changeProvider}
                setSetting={setSetting}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>{preset?.help || provider.description}</span>
                {provider.docs_url ? (
                    <a
                        href={provider.docs_url}
                        target="_blank"
                        rel="noreferrer noopener"
                        title={`Open ${provider.label} to find these details`}
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-blue-700 hover:underline"
                    >
                        Where do I find these?
                        <ExternalLink className="size-3" />
                    </a>
                ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">{basicFields.map(renderField)}</div>

            {advancedFields.length ? (
                <details className="rounded-lg border border-slate-200">
                    <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-700">
                        More options <span className="font-normal text-slate-400">(optional)</span>
                    </summary>
                    <div className="grid gap-4 border-t border-slate-200 p-4 sm:grid-cols-2">
                        {advancedFields.map(renderField)}
                    </div>
                </details>
            ) : null}
        </div>
    );
}

/** The saved account's last connection check, with a button to run it again. */
function ConnectionStatus({ account, onTested }) {
    const [testing, setTesting] = useState(false);
    const status = account.health_status;
    const tone =
        status === "healthy"
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : status === "failed"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-amber-200 bg-amber-50 text-amber-800";
    const label =
        status === "healthy"
            ? "Connected"
            : status === "failed"
              ? "Connection failed"
              : "Not tested yet";

    const test = async () => {
        setTesting(true);
        try {
            await communicationAccountService.test(account.id);
            toastNotify.success("Connection verified.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Connection test failed.");
        } finally {
            setTesting(false);
            await onTested?.(account);
        }
    };

    return (
        <div
            className={`flex flex-col gap-2 rounded-lg border px-4 py-3 sm:flex-row sm:items-start sm:justify-between ${tone}`}
        >
            <div className="min-w-0 text-sm">
                <p className="flex items-center gap-1.5 font-semibold">
                    {status === "healthy" ? (
                        <CheckCircle2 className="size-4" />
                    ) : (
                        <CircleAlert className="size-4" />
                    )}
                    {label}
                </p>
                {account.last_error ? (
                    <p className="mt-1 break-words text-xs leading-5">{account.last_error}</p>
                ) : null}
            </div>
            <button
                type="button"
                onClick={test}
                disabled={testing}
                title="Check these credentials with the provider"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 disabled:opacity-60"
            >
                <RefreshCw className={`size-3.5 ${testing ? "animate-spin" : ""}`} />
                {testing ? "Testing…" : "Test connection"}
            </button>
        </div>
    );
}

function defaultOf(provider, key) {
    return provider.fields.find((field) => field.key === key)?.default;
}

/**
 * One list of services. For email, mailboxes reached over SMTP (Gmail, Outlook, ...) appear
 * by name next to the API services, so the admin picks what they actually use.
 */
function ServicePicker({ providers, form, changeProvider, setSetting }) {
    const smtp = providers.find((item) => item.presets?.length);
    const apiProviders = providers.filter((item) => item !== smtp);
    const value =
        smtp && form.provider === smtp.key
            ? `${smtp.key}:${form.settings.preset || ""}`
            : form.provider;

    const choose = (choice) => {
        const [key, presetKey] = choice.split(":");
        if (key !== form.provider) changeProvider(key);
        if (!smtp || key !== smtp.key) return;

        const preset = smtp.presets.find((item) => item.key === presetKey);
        setSetting("preset", presetKey || "");
        if (!preset) return;
        setSetting("host", preset.host);
        setSetting("port", preset.port);
        setSetting("encryption", preset.encryption);
        if (preset.username) setSetting("username", preset.username);
    };

    return (
        <Field label={smtp ? "Email service" : "Provider"} required>
            <select
                className={inputClass}
                value={value}
                onChange={(event) => choose(event.target.value)}
                title="Choose the service that sends these messages"
            >
                {smtp ? (
                    <>
                        <optgroup label="Your mailbox (SMTP)">
                            {smtp.presets.map((item) => (
                                <option key={item.key} value={`${smtp.key}:${item.key}`}>
                                    {item.label}
                                </option>
                            ))}
                            <option value={`${smtp.key}:`}>Other mail server (SMTP)</option>
                        </optgroup>
                        <optgroup label="Email sending service (recommended for volume)">
                            {apiProviders.map((item) => (
                                <option key={item.key} value={item.key}>
                                    {item.label}
                                </option>
                            ))}
                        </optgroup>
                    </>
                ) : (
                    providers.map((item) => (
                        <option key={item.key} value={item.key}>
                            {item.label}
                        </option>
                    ))
                )}
            </select>
        </Field>
    );
}

function FieldInput({ field, value, required, onChange }) {
    const common = {
        className: inputClass,
        required,
        placeholder: field.placeholder || undefined,
    };

    if (field.type === "select") {
        return (
            <select
                {...common}
                value={value ?? field.default ?? ""}
                onChange={(event) => onChange(event.target.value)}
            >
                {field.options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        );
    }

    if (field.type === "textarea") {
        return (
            <textarea
                {...common}
                rows={5}
                spellCheck={false}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-100"
                value={value ?? ""}
                onChange={(event) => onChange(event.target.value)}
            />
        );
    }

    if (field.type === "number") {
        return (
            <input
                {...common}
                type="number"
                min="1"
                max="65535"
                value={value ?? ""}
                onChange={(event) =>
                    onChange(event.target.value === "" ? "" : Number(event.target.value))
                }
            />
        );
    }

    return (
        <input
            {...common}
            type={
                field.type === "password" ? "password" : field.type === "email" ? "email" : "text"
            }
            autoComplete={field.secret ? "new-password" : "off"}
            autoCapitalize="none"
            spellCheck={false}
            {...(field.secret ? { "data-1p-ignore": true, "data-lpignore": "true" } : {})}
            value={value ?? ""}
            onChange={(event) => onChange(event.target.value)}
        />
    );
}

function Field({ label, required = false, children }) {
    return (
        <label className="grid gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
                {required ? (
                    <span className="ml-1 text-red-500" aria-hidden="true">
                        *
                    </span>
                ) : null}
            </span>
            {children}
        </label>
    );
}
