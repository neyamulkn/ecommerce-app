import { CheckCircle2, Plus, RefreshCw, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import WhatsAppLanguageSelect from "@backend/components/input/WhatsAppLanguageSelect";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import {
    communicationProviderTemplateItems,
    communicationProviderTemplateService,
} from "./communicationProviderTemplateService";

const emptyForm = {
    name: "",
    category: "utility",
    language: "en_US",
    body: "",
    footer: "",
    parameter_format: "named",
    body_examples: {},
    add_security_recommendation: true,
    code_expiration_minutes: 10,
};

export default function WhatsAppTemplateManager({ accounts, onAccountsChanged }) {
    const availableAccounts = useMemo(
        () => accounts.filter((account) => account.is_active),
        [accounts]
    );
    const [accountId, setAccountId] = useState("");
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState("");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [form, setForm] = useState(emptyForm);

    useEffect(() => {
        if (!availableAccounts.length) {
            setAccountId("");
            return;
        }

        const currentExists = availableAccounts.some(
            (account) => String(account.id) === String(accountId)
        );

        if (!currentExists) {
            const preferred =
                availableAccounts.find((account) => account.is_default_transactional) ||
                availableAccounts[0];
            setAccountId(String(preferred.id));
        }
    }, [accountId, availableAccounts]);

    const loadTemplates = useCallback(async () => {
        if (!accountId) {
            setTemplates([]);
            return;
        }

        setLoading(true);
        try {
            const response = await communicationProviderTemplateService.list({
                channel: "whatsapp",
                account_id: Number(accountId),
                status: "all",
                per_page: 100,
            });
            setTemplates(communicationProviderTemplateItems(response));
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Could not load WhatsApp templates."
            );
        } finally {
            setLoading(false);
        }
    }, [accountId]);

    useEffect(() => {
        loadTemplates();
    }, [loadTemplates]);

    const variableNames = useMemo(() => {
        const matches = [...form.body.matchAll(/\{\{([a-z][a-z0-9_]*)\}\}/g)];
        return [...new Set(matches.map((match) => match[1]))];
    }, [form.body]);

    useEffect(() => {
        setForm((current) => {
            const examples = {};

            variableNames.forEach((name) => {
                examples[name] = current.body_examples[name] || "";
            });

            return { ...current, body_examples: examples };
        });
    }, [variableNames]);

    const sync = async () => {
        setBusy("sync");
        try {
            const response = await communicationProviderTemplateService.sync(accountId);
            toastNotify.success(response.data?.message || "Templates synced from Meta.");
            await loadTemplates();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Template sync failed.");
        } finally {
            setBusy("");
        }
    };

    const submit = async (event) => {
        event.preventDefault();
        setBusy("create");

        try {
            await communicationProviderTemplateService.create({
                ...form,
                account_id: Number(accountId),
            });
            toastNotify.success("Template submitted to Meta for review.");
            setDialogOpen(false);
            setForm(emptyForm);
            await loadTemplates();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Template submission failed.");
        } finally {
            setBusy("");
        }
    };

    const makeDefault = async (template) => {
        setBusy("default-" + template.id);

        try {
            await communicationProviderTemplateService.makeDefault(template.id);
            toastNotify.success("Default WhatsApp template updated.");
            await onAccountsChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not update the default.");
        } finally {
            setBusy("");
        }
    };

    const selectedAccount = accounts.find((account) => String(account.id) === String(accountId));

    return (
        <div className="mt-5 border-t border-slate-100 pt-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h4 className="font-semibold text-slate-900">WhatsApp message templates</h4>
                    <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">
                        Approved Meta templates are stored in Core and shared with Conversations,
                        Marketing, order, and automation workflows.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <select
                        value={accountId}
                        onChange={(event) => setAccountId(event.target.value)}
                        className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs"
                    >
                        {availableAccounts.map((account) => (
                            <option key={account.id} value={account.id}>
                                {account.label}
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        disabled={!accountId || Boolean(busy)}
                        onClick={sync}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                        <RefreshCw
                            className={"size-3.5" + (busy === "sync" ? " animate-spin" : "")}
                        />
                        Sync from Meta
                    </button>
                    <button
                        type="button"
                        disabled={!accountId || Boolean(busy)}
                        onClick={() => setDialogOpen(true)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-cPrimary600 px-3 text-xs font-medium text-white disabled:opacity-50"
                    >
                        <Plus className="size-3.5" />
                        Submit template
                    </button>
                </div>
            </div>

            {!availableAccounts.length ? (
                <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">
                    Add and activate a WhatsApp account before managing templates.
                </p>
            ) : loading ? (
                <p className="mt-4 text-sm text-slate-500">Loading templates...</p>
            ) : templates.length ? (
                <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    {templates.map((template) => {
                        const isDefault =
                            Number(selectedAccount?.default_provider_template_id) ===
                            Number(template.id);

                        return (
                            <article
                                key={template.id}
                                className="rounded-lg border border-slate-200 p-4"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="truncate text-sm font-semibold text-slate-900">
                                                {template.name}
                                            </p>
                                            <StatusBadge status={template.status} />
                                            {isDefault ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                                                    <CheckCircle2 className="size-3" />
                                                    Default
                                                </span>
                                            ) : null}
                                        </div>
                                        <p className="mt-1 text-[11px] uppercase tracking-wide text-slate-400">
                                            {template.category || "utility"} · {template.language} · {template.parameter_format || "positional"}
                                        </p>
                                    </div>
                                    {template.status === "approved" && template.category !== "authentication" && !isDefault ? (
                                        <button
                                            type="button"
                                            disabled={Boolean(busy)}
                                            onClick={() => makeDefault(template)}
                                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-50"
                                        >
                                            <Star className="size-3" />
                                            Set default
                                        </button>
                                    ) : null}
                                </div>
                                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                                    {template.body || "Body will appear after Meta sync."}
                                </p>
                                {template.rejection_reason ? (
                                    <p className="mt-2 text-xs text-red-600">
                                        {template.rejection_reason}
                                    </p>
                                ) : null}
                                {template.last_synced_at ? (
                                    <p className="mt-3 text-[11px] text-slate-400">
                                        Last synced {formatDateTime(template.last_synced_at)}
                                    </p>
                                ) : null}
                            </article>
                        );
                    })}
                </div>
            ) : (
                <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                    No templates found for this account. Sync existing templates or submit one to
                    Meta.
                </p>
            )}

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Submit WhatsApp template</DialogTitle>
                        <DialogDescription>
                            Meta reviews provider templates before they can be used outside the
                            customer-service window.
                        </DialogDescription>
                    </DialogHeader>
                    <form className="space-y-4" onSubmit={submit}>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label="Template name"
                                hint="Use lowercase letters, numbers, and underscores."
                            >
                                <input
                                    required
                                    pattern="[a-z0-9_]+"
                                    value={form.name}
                                    onChange={(event) =>
                                        setForm((current) => ({
                                            ...current,
                                            name: event.target.value.toLowerCase(),
                                        }))
                                    }
                                    placeholder="template_name"
                                    className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                                />
                            </Field>
                            <Field
                                label="Language"
                                hint="The message must be written in this language. Create a separate template for each language."
                            >
                                <WhatsAppLanguageSelect
                                    required
                                    value={form.language}
                                    onChange={(event) =>
                                        setForm((current) => ({
                                            ...current,
                                            language: event.target.value,
                                        }))
                                    }
                                />
                            </Field>
                        </div>
                        <Field
                            label="Category"
                            hint="Authentication is reserved for OTP codes; its protected message is generated by Meta."
                        >
                            <select
                                value={form.category}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        category: event.target.value,
                                    }))
                                }
                                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                            >
                                <option value="utility">Utility</option>
                                <option value="marketing">Marketing</option>
                                <option value="authentication">Authentication</option>
                            </select>
                        </Field>
                        {form.category === "authentication" ? (
                            <div className="space-y-4 rounded-lg border border-blue-100 bg-blue-50/60 p-4">
                                <p className="text-sm font-semibold text-slate-800">OTP authentication template</p>
                                <p className="text-xs leading-5 text-slate-600">
                                    Meta generates the protected OTP body and a Copy Code button. Send the OTP as the template&apos;s first parameter.
                                </p>
                                <label className="flex items-center gap-2 text-sm text-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={form.add_security_recommendation}
                                        onChange={(event) =>
                                            setForm((current) => ({
                                                ...current,
                                                add_security_recommendation: event.target.checked,
                                            }))
                                        }
                                    />
                                    Add Meta&apos;s security recommendation
                                </label>
                                <Field label="Code expires after">
                                    <select
                                        value={form.code_expiration_minutes}
                                        onChange={(event) =>
                                            setForm((current) => ({
                                                ...current,
                                                code_expiration_minutes: Number(event.target.value),
                                            }))
                                        }
                                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                                    >
                                        {[5, 10, 15, 30, 60].map((minutes) => (
                                            <option key={minutes} value={minutes}>{minutes} minutes</option>
                                        ))}
                                    </select>
                                </Field>
                            </div>
                        ) : (
                            <>
                                <Field label="Body">
                                    <textarea
                                        required
                                        maxLength={1024}
                                        rows={5}
                                        value={form.body}
                                        onChange={(event) =>
                                            setForm((current) => ({
                                                ...current,
                                                body: event.target.value,
                                            }))
                                        }
                                        placeholder="Hello {{customer_name}}, your order {{order_number}} is confirmed."
                                        className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                                    />
                                </Field>
                                {variableNames.map((name, index) => (
                                    <Field key={name} label={"Sample value for {{" + name + "}}"}>
                                        <input
                                            required
                                            autoFocus={index === 0}
                                            value={form.body_examples[name] || ""}
                                            onChange={(event) =>
                                                setForm((current) => ({
                                                    ...current,
                                                    body_examples: {
                                                        ...current.body_examples,
                                                        [name]: event.target.value,
                                                    },
                                                }))
                                            }
                                            placeholder={name === "customer_name" ? "Neyamul Kobir" : "Example value"}
                                            className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                                        />
                                    </Field>
                                ))}
                                <Field label="Footer (optional)">
                                    <input
                                        maxLength={60}
                                        value={form.footer}
                                        onChange={(event) =>
                                            setForm((current) => ({
                                                ...current,
                                                footer: event.target.value,
                                            }))
                                        }
                                        className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm"
                                    />
                                </Field>
                            </>
                        )}                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={busy === "create"}
                                onClick={() => setDialogOpen(false)}
                                className="h-10 rounded-md border border-slate-200 px-4 text-sm font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={busy === "create"}
                                className="h-10 rounded-md bg-cPrimary600 px-4 text-sm font-medium text-white disabled:opacity-50"
                            >
                                {busy === "create" ? "Submitting..." : "Submit to Meta"}
                            </button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function Field({ label, hint, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
            {children}
            {hint ? (
                <span className="mt-1 block text-xs font-normal leading-5 text-slate-400">
                    {hint}
                </span>
            ) : null}
        </label>
    );
}

function StatusBadge({ status }) {
    const className =
        status === "approved"
            ? "bg-emerald-50 text-emerald-700"
            : status === "rejected"
              ? "bg-red-50 text-red-700"
              : "bg-amber-50 text-amber-700";

    return (
        <span className={"rounded-full px-2 py-0.5 text-[11px] font-semibold " + className}>
            {status}
        </span>
    );
}
