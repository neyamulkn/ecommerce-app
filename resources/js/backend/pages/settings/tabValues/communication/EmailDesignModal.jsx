import { AlertTriangle, Save } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AppModal } from "@backend/modal/AppModal";
import { toastNotify } from "@backend/utils/toast";

import EmailTemplateContentEditor from "./EmailTemplateContentEditor";
import { unknownTemplateVariables } from "./emailTemplateVariables";
import { notificationTemplateService } from "./notificationTemplateService";
import VariableInsertMenu from "./VariableInsertMenu";

function DesignEditor({ label, value, onChange, variables, disabled }) {
    const editorRef = useRef(null);
    const selectionRef = useRef(null);

    const editorReady = useCallback((editor) => {
        editorRef.current = editor;
        if (!editor) return;
        editor.on("selection-change", (range) => {
            if (range) selectionRef.current = range;
        });
    }, []);

    const insert = (variable) => {
        const editor = editorRef.current;
        if (!editor) return;
        const token = `{{${variable}}}`;
        const range = selectionRef.current || { index: Math.max(editor.getLength() - 1, 0), length: 0 };
        if (range.length) editor.deleteText(range.index, range.length, "user");
        editor.insertText(range.index, token, "user");
        editor.setSelection(range.index + token.length, 0, "silent");
        editor.focus();
        selectionRef.current = { index: range.index + token.length, length: 0 };
    };

    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-800">{label}</span>
                <VariableInsertMenu variables={variables} onInsert={insert} disabled={disabled} />
            </div>
            <EmailTemplateContentEditor
                value={value}
                onChange={onChange}
                minHeight={120}
                maxHeight={260}
                disabled={disabled}
                onEditorReady={editorReady}
            />
        </div>
    );
}

export default function EmailDesignModal({ open, onClose, design, canManage, onSaved }) {
    const [form, setForm] = useState({ header: "", footer: "" });
    const [saving, setSaving] = useState(false);
    const unknownVariables = useMemo(
        () => unknownTemplateVariables(form.header, form.footer, design?.variables || []),
        [design?.variables, form.footer, form.header]
    );

    useEffect(() => {
        if (open) setForm({ header: design?.header || "", footer: design?.footer || "" });
    }, [design, open]);

    const save = async () => {
        if (unknownVariables.length > 0) return;
        setSaving(true);
        try {
            const updated = await notificationTemplateService.updateDesign(form);
            onSaved(updated);
            toastNotify.success("Shared email design saved.");
            onClose();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save email design.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <AppModal
            openModal={open}
            onClose={onClose}
            title="Email header & footer"
            subTitle="Set the shared header and footer that templates can insert when needed."
            maxWidth="w-[min(94vw,820px)] max-w-[820px]"
            footer={
                <button
                    type="button"
                    onClick={save}
                    disabled={!canManage || saving || unknownVariables.length > 0}
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                    <Save className="size-4" />
                    {saving ? "Saving..." : "Save design"}
                </button>
            }
        >
            <div className="space-y-5 p-1">
                <DesignEditor
                    label="Header"
                    value={form.header}
                    onChange={(header) => setForm((current) => ({ ...current, header }))}
                    variables={design?.variables || []}
                    disabled={!canManage}
                />
                <DesignEditor
                    label="Footer"
                    value={form.footer}
                    onChange={(footer) => setForm((current) => ({ ...current, footer }))}
                    variables={design?.variables || []}
                    disabled={!canManage}
                />
                {unknownVariables.length > 0 ? (
                    <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                        <p>Remove unknown {unknownVariables.map((name) => `{{${name}}}`).join(", ")} before saving.</p>
                    </div>
                ) : null}
            </div>
        </AppModal>
    );
}
