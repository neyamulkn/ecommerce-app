import {
    AlertTriangle,
    Check,
    Eye,
    FileText,
    Palette,
    Plus,
    RotateCcw,
    Save,
    Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import EmailDesignModal from "./EmailDesignModal";
import EmailTemplateContentEditor from "./EmailTemplateContentEditor";
import EmailTemplatePreview from "./EmailTemplatePreview";
import { unknownTemplateVariables } from "./emailTemplateVariables";
import { notificationTemplateService } from "./notificationTemplateService";
import VariableInsertMenu from "./VariableInsertMenu";

const inputClass =
    "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-50";

const HEADER_TOKEN = "{{email_header}}";
const FOOTER_TOKEN = "{{email_footer}}";
const SUBJECT_VARIABLES = new Set([
    "title",
    "recipient_name",
    "customer_name",
    "order_number",
    "return_number",
    "status_label",
    "site_name",
]);

function toForm(template) {
    return {
        subject: template?.subject || "",
        body: template?.body || "",
    };
}

export default function EmailTemplates({ initialTemplateId = null }) {
    const can = useCan();
    const canManage = can("settings-edit");
    const [templates, setTemplates] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [form, setForm] = useState(toForm());
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [designOpen, setDesignOpen] = useState(false);
    const [design, setDesign] = useState({ header: "", footer: "", variables: [] });
    const subjectRef = useRef(null);
    const contentEditorRef = useRef(null);
    const contentSelectionRef = useRef(null);
    const selectionHandlerRef = useRef(null);
    const lastTargetRef = useRef("content");
    // Read once when the page opens; later picks in the list are the admin's.
    const initialTemplateIdRef = useRef(initialTemplateId);

    const selected = templates.find((template) => template.id === selectedId) || null;
    const dirty = selected ? JSON.stringify(form) !== JSON.stringify(toForm(selected)) : false;
    const filtered = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return templates;

        return templates.filter((template) =>
            [template.name, template.module, template.description, template.key]
                .filter(Boolean)
                .some((value) => String(value).toLowerCase().includes(query))
        );
    }, [search, templates]);
    const unknownVariables = useMemo(
        () => unknownTemplateVariables(form.subject, form.body, selected?.variables || []),
        [form.body, form.subject, selected?.variables]
    );

    const handleEditorReady = useCallback((editor) => {
        if (contentEditorRef.current && selectionHandlerRef.current) {
            contentEditorRef.current.off("selection-change", selectionHandlerRef.current);
        }

        contentEditorRef.current = editor;
        contentSelectionRef.current = null;
        selectionHandlerRef.current = null;

        if (!editor) return;

        const handleSelection = (range) => {
            if (!range) return;
            contentSelectionRef.current = range;
            lastTargetRef.current = "content";
        };

        selectionHandlerRef.current = handleSelection;
        editor.on("selection-change", handleSelection);
    }, []);

    useEffect(() => {
        let active = true;

        Promise.all([notificationTemplateService.list(), notificationTemplateService.design()])
            .then(([data, emailDesign]) => {
                if (!active) return;
                const items = Array.isArray(data.items) ? data.items : [];
                setTemplates(items);
                // Opened from a message's "Edit email" in Notification Rules: start on that template.
                const first =
                    items.find(
                        (template) => String(template.id) === String(initialTemplateIdRef.current)
                    ) || items[0];
                if (first) {
                    setSelectedId(first.id);
                    setForm(toForm(first));
                }
                setDesign(emailDesign);
            })
            .catch((error) => {
                toastNotify.error(
                    error.response?.data?.message || "Failed to load email templates."
                );
            })
            .finally(() => active && setLoading(false));

        return () => {
            active = false;
        };
    }, []);

    const selectTemplate = (template) => {
        if (dirty && !window.confirm("Discard unsaved template changes?")) return;
        setSelectedId(template.id);
        setForm(toForm(template));
    };

    const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

    const prepareVariableTarget = (target) => {
        lastTargetRef.current = target;

        if (target === "subject" && subjectRef.current) {
            subjectRef.current.dataset.selectionStart = String(
                subjectRef.current.selectionStart ?? form.subject.length
            );
            subjectRef.current.dataset.selectionEnd = String(
                subjectRef.current.selectionEnd ?? form.subject.length
            );
        }
    };

    const insertVariable = (variable) => {
        if (!canManage) return;
        const token = `{{${variable}}}`;

        if (lastTargetRef.current === "content" && contentEditorRef.current) {
            const editor = contentEditorRef.current;
            const range = contentSelectionRef.current || {
                index: Math.max(editor.getLength() - 1, 0),
                length: 0,
            };
            if (range.length) editor.deleteText(range.index, range.length, "user");
            editor.insertText(range.index, token, "user");
            editor.setSelection(range.index + token.length, 0, "silent");
            editor.focus();
            contentSelectionRef.current = { index: range.index + token.length, length: 0 };
            return;
        }

        const input = subjectRef.current;
        const start = Number(
            input?.dataset.selectionStart ?? input?.selectionStart ?? form.subject.length
        );
        const end = Number(input?.dataset.selectionEnd ?? input?.selectionEnd ?? start);
        const subject = `${form.subject.slice(0, start)}${token}${form.subject.slice(end)}`;
        update("subject", subject);
        requestAnimationFrame(() => {
            input?.focus();
            input?.setSelectionRange(start + token.length, start + token.length);
        });
    };

    const insertContentBlock = (variable) => {
        if (!canManage || !contentEditorRef.current) return;
        const editor = contentEditorRef.current;
        const token = `{{${variable}}}`;
        const index = variable === "email_header" ? 0 : Math.max(editor.getLength() - 1, 0);
        const text = variable === "email_header" ? `${token}\n` : `\n\n${token}`;
        editor.insertText(index, text, "user");
        editor.setSelection(index + text.length, 0, "silent");
        editor.focus();
    };

    const useDefault = () => {
        if (!selected) return;
        setForm(toForm({ subject: selected.default_subject, body: selected.default_body }));
    };

    const save = async () => {
        if (!selected || !dirty || unknownVariables.length > 0) return;
        setSaving(true);

        try {
            const updated = await notificationTemplateService.update(selected.id, {
                subject: form.subject,
                body: form.body,
            });
            setTemplates((current) =>
                current.map((template) => (template.id === updated.id ? updated : template))
            );
            setForm(toForm(updated));
            toastNotify.success("Email template saved.");
        } catch (error) {
            const errors = error.response?.data?.errors;
            const firstError = errors ? Object.values(errors).flat()[0] : null;
            toastNotify.error(
                firstError || error.response?.data?.message || "Failed to save email template."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Loading email templates...
            </div>
        );
    }

    return (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="grid min-h-[560px] lg:grid-cols-[300px_minmax(0,1fr)]">
                <aside className="border-b border-slate-200 bg-slate-50/70 lg:border-b-0 lg:border-r">
                    <div className="border-b border-slate-200 p-4">
                        <h3 className="font-semibold text-slate-950">Email templates</h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                            Customize customer-facing transactional emails.
                        </p>
                        <label className="relative mt-3 block">
                            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search templates..."
                                className={`${inputClass} pl-9`}
                            />
                        </label>
                    </div>

                    <div className="max-h-[510px] overflow-y-auto p-2">
                        {filtered.map((template) => {
                            const active = template.id === selectedId;
                            return (
                                <button
                                    key={template.id}
                                    type="button"
                                    onClick={() => selectTemplate(template)}
                                    className={`mb-1 w-full rounded-lg border px-3 py-3 text-left transition ${active ? "border-sky-200 bg-white shadow-sm" : "border-transparent hover:border-slate-200 hover:bg-white"}`}
                                >
                                    <span className="flex items-start justify-between gap-2">
                                        <span className="min-w-0">
                                            <span className="block truncate text-xs font-semibold uppercase tracking-wide text-sky-700">
                                                {template.module || "Core"}
                                            </span>
                                            <span className="mt-1 block text-sm font-semibold text-slate-900">
                                                {template.name}
                                            </span>
                                        </span>
                                        {active ? (
                                            <Check className="mt-0.5 size-4 shrink-0 text-sky-600" />
                                        ) : null}
                                    </span>
                                </button>
                            );
                        })}

                        {filtered.length === 0 ? (
                            <p className="p-5 text-center text-sm text-slate-500">
                                No template found.
                            </p>
                        ) : null}
                    </div>
                </aside>

                {selected ? (
                    <div className="min-w-0">
                        <header className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex size-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                                        <FileText className="size-4" />
                                    </span>
                                    <div>
                                        <h3 className="font-semibold text-slate-950">
                                            {selected.name}
                                        </h3>
                                        <p className="text-xs text-slate-500">{selected.key}</p>
                                    </div>
                                </div>
                                {selected.description ? (
                                    <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
                                        {selected.description}
                                    </p>
                                ) : null}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => setDesignOpen(true)}
                                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    <Palette className="size-4" />
                                    Email header &amp; footer
                                </button>
                            </div>
                        </header>

                        <div className="space-y-5 p-5">
                            <label className="block space-y-1.5">
                                <span className="flex items-center justify-between gap-3">
                                    <span className="text-sm font-semibold text-slate-800">
                                        Email subject
                                    </span>
                                    <VariableInsertMenu
                                        variables={(selected.variables || []).filter((variable) =>
                                            SUBJECT_VARIABLES.has(variable)
                                        )}
                                        onPrepare={() => prepareVariableTarget("subject")}
                                        onInsert={insertVariable}
                                        disabled={!canManage}
                                    />
                                </span>
                                <input
                                    ref={subjectRef}
                                    value={form.subject}
                                    onChange={(event) => update("subject", event.target.value)}
                                    onFocus={() => {
                                        lastTargetRef.current = "subject";
                                    }}
                                    disabled={!canManage}
                                    className={inputClass}
                                    placeholder="Email subject"
                                />
                            </label>

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-sm font-semibold text-slate-800">
                                        Email content
                                    </span>
                                    <div className="flex flex-wrap justify-end gap-2">
                                        {!form.body.includes(HEADER_TOKEN) ? (
                                            <button
                                                type="button"
                                                onClick={() => insertContentBlock("email_header")}
                                                disabled={!canManage}
                                                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                            >
                                                <Plus className="size-3.5" /> Header
                                            </button>
                                        ) : null}
                                        {!form.body.includes(FOOTER_TOKEN) ? (
                                            <button
                                                type="button"
                                                onClick={() => insertContentBlock("email_footer")}
                                                disabled={!canManage}
                                                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                            >
                                                <Plus className="size-3.5" /> Footer
                                            </button>
                                        ) : null}
                                        <VariableInsertMenu
                                            variables={(selected.variables || []).filter(
                                                (variable) =>
                                                    !["email_header", "email_footer"].includes(
                                                        variable
                                                    )
                                            )}
                                            onPrepare={() => prepareVariableTarget("content")}
                                            onInsert={insertVariable}
                                            disabled={!canManage}
                                        />
                                    </div>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2">
                                    <EmailTemplateContentEditor
                                        value={form.body}
                                        onChange={(value) => update("body", value)}
                                        disabled={!canManage}
                                        onEditorReady={handleEditorReady}
                                    />
                                </div>
                                <p className="text-xs leading-5 text-slate-500">
                                    Variables are replaced automatically when the email is sent.
                                    Header and footer can be added or removed directly in this
                                    content.
                                </p>
                            </div>

                            {unknownVariables.length > 0 ? (
                                <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                    <div>
                                        <p className="font-semibold">Unknown variable</p>
                                        <p className="mt-0.5 text-xs leading-5">
                                            Remove{" "}
                                            {unknownVariables
                                                .map((name) => `{{${name}}}`)
                                                .join(", ")}{" "}
                                            before saving.
                                        </p>
                                    </div>
                                </div>
                            ) : null}
                        </div>

                        <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-5 py-3 backdrop-blur">
                            <button
                                type="button"
                                onClick={useDefault}
                                disabled={!canManage}
                                className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <RotateCcw className="size-4" />
                                Use default
                            </button>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPreviewOpen(true)}
                                    className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    <Eye className="size-4" />
                                    Preview
                                </button>
                                <button
                                    type="button"
                                    onClick={save}
                                    disabled={
                                        !canManage ||
                                        !dirty ||
                                        saving ||
                                        unknownVariables.length > 0
                                    }
                                    className="inline-flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Save className="size-4" />
                                    {saving ? "Saving..." : "Save template"}
                                </button>
                            </div>
                        </footer>
                        <EmailTemplatePreview
                            open={previewOpen}
                            onClose={() => setPreviewOpen(false)}
                            subject={form.subject}
                            body={form.body}
                            design={design}
                        />
                        <EmailDesignModal
                            open={designOpen}
                            onClose={() => setDesignOpen(false)}
                            design={design}
                            canManage={canManage}
                            onSaved={setDesign}
                        />
                    </div>
                ) : (
                    <div className="grid place-items-center p-8 text-sm text-slate-500">
                        Select an email template to edit.
                    </div>
                )}
            </div>
        </section>
    );
}
