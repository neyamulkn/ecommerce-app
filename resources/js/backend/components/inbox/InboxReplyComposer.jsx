import { Lock, Paperclip, RefreshCw, Send, X } from "lucide-react";
import { useRef, useState } from "react";

import AttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";
import { toastNotify } from "@backend/utils/toast";

const defaults = {
    allowed_extensions: ["pdf", "jpg", "jpeg", "png", "webp", "txt", "csv", "docx", "xlsx"],
    max_files: 5,
    max_file_mb: 5,
};

export default function InboxReplyComposer({
    actions,
    appearance,
    autoFocus = true,
    capabilities,
    className,
    classNames = {},
    compact = false,
    disabled = false,
    display,
    files = [],
    internal = false,
    limits,
    message = "",
    onFilesChange,
    onInternalChange,
    onMessageChange,
    onSubmit,
    onValidationError = (text) => toastNotify.error(text),
    placeholder,
    sending = false,
    // Messenger-style: Enter sends, Shift+Enter adds a line. Ctrl+Enter always sends.
    submitOnEnter = false,
    supportsAttachments = false,
    supportsInternal = false,
    toolbar,
}) {
    const fileInputRef = useRef(null);
    const formRef = useRef(null);
    const [dragging, setDragging] = useState(false);
    const rules = { ...defaults, ...(limits || {}) };
    const attachmentsEnabled = capabilities?.attachments ?? supportsAttachments;
    const view = {
        attachmentCounter: true, characterCount: true, clearAttachments: true, dragDrop: true,
        internalNotice: true, shortcutHint: true, tabs: true,
        ...(display || {}),
    };
    const internalNotesEnabled = capabilities?.internalNotes ?? supportsInternal;
    const maxLength = Number(capabilities?.maxLength || 10000);
    const cleanMessage = message.trim();
    const shortcutHint = submitOnEnter ? "Enter to send · Shift+Enter for a new line" : "Ctrl+Enter to send";
    const canSubmit = !disabled && (cleanMessage.length >= 2 || (cleanMessage.length === 0 && files.length > 0));
    const appearanceStyle = appearance ? {
        "--inbox-composer-accent": appearance.accent,
        "--inbox-composer-bg": appearance.background,
    } : undefined;

    const selectFiles = (selected) => {
        const incoming = Array.from(selected || []);
        const available = Math.max(0, Number(rules.max_files) - files.length);
        const allowed = new Set(rules.allowed_extensions.map((extension) => String(extension).toLowerCase()));
        const maxBytes = Number(rules.max_file_mb) * 1024 * 1024;
        const accepted = incoming.slice(0, available).filter((file) => {
            const extension = file.name.split(".").pop()?.toLowerCase() || "";
            if (!allowed.has(extension) || !file.size || file.size > maxBytes) {
                onValidationError(`${file.name}: unsupported type or maximum size is ${rules.max_file_mb} MB.`);
                return false;
            }
            return !files.some((current) => current.name === file.name && current.size === file.size && current.lastModified === file.lastModified);
        });
        if (incoming.length > available) onValidationError(`A message can contain up to ${rules.max_files} files.`);
        onFilesChange?.([...files, ...accepted]);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const composerFiles = files.map((file, index) => ({
        file,
        id: `${file.name}-${file.size}-${file.lastModified}-${index}`,
        name: file.name,
        size: formatBytes(file.size),
        type: file.type,
    }));

    return (
        <form ref={formRef} onSubmit={onSubmit} onDragEnter={(event) => { event.preventDefault(); if (attachmentsEnabled && view.dragDrop) setDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }} onDrop={(event) => { event.preventDefault(); setDragging(false); if (attachmentsEnabled && view.dragDrop) selectFiles(event.dataTransfer.files); }} className={cn("relative bg-[var(--inbox-composer-bg,_transparent)]", compact ? "p-3" : "p-4", className)} style={appearanceStyle}>
            {dragging && view.dragDrop ? <div className={cn("pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-cPrimary400 bg-cPrimary50/95 text-sm font-semibold text-cPrimary700", classNames.dropZone)}>Drop files to attach</div> : null}
            {view.tabs || toolbar ? <div className={cn("mb-3 flex items-center gap-1 border-b border-slate-100 dark:border-slate-800", classNames.tabs)}>
                {view.tabs ? <button type="button" onClick={() => onInternalChange?.(false)} className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold ${!internal ? "border-cPrimary600 text-cPrimary700" : "border-transparent text-slate-500"}`}><Send size={13} />Reply to customer</button> : null}
                {view.tabs && internalNotesEnabled ? <button type="button" onClick={() => onInternalChange?.(true)} className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold ${internal ? "border-amber-500 text-amber-700" : "border-transparent text-slate-500"}`}><Lock size={12} />Internal note</button> : null}
                {toolbar ? <div className="ml-auto">{toolbar}</div> : null}
            </div> : null}
            {internal && view.internalNotice ? <div className={cn("mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700", classNames.internalNotice)}><Lock size={13} />Only staff can see this note.</div> : null}
            <textarea autoFocus={autoFocus} rows={compact ? 2 : 3} minLength={files.length ? undefined : 2} maxLength={maxLength} value={message} onChange={(event) => onMessageChange?.(event.target.value)} onKeyDown={(event) => {
                if (disabled || event.key !== "Enter" || event.nativeEvent.isComposing) return;
                const send = event.ctrlKey || event.metaKey || (submitOnEnter && !event.shiftKey);
                if (!send) return;
                event.preventDefault();
                if (!sending && canSubmit) formRef.current?.requestSubmit();
            }} placeholder={placeholder || (internal ? "Write a private note for your team..." : "Write a clear, helpful reply to the customer...")} disabled={disabled} className={cn("w-full resize-y rounded-xl border px-3.5 py-3 text-sm leading-6 outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400", internal ? "border-amber-200 bg-amber-50/30 focus:border-amber-400 focus:ring-amber-100" : "border-slate-200 bg-white focus:border-cPrimary400 focus:ring-cPrimary100 dark:border-slate-700 dark:bg-cDarkView", classNames.textarea)} />
            {composerFiles.length ? <AttachmentComposer attachments={composerFiles} onRemove={(item) => onFilesChange?.(files.filter((file) => file !== item.file))} variant="list" className={cn("mt-3", classNames.attachments)} /> : null}
            <div className={cn("mt-3 flex flex-wrap items-center justify-between gap-3", classNames.footer)}>
                <div className="flex items-center gap-2">{attachmentsEnabled ? <><button type="button" disabled={disabled || sending || files.length >= rules.max_files} onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 disabled:opacity-50"><Paperclip size={14} />Attach files</button><input ref={fileInputRef} type="file" hidden multiple accept={rules.allowed_extensions.map((extension) => `.${extension}`).join(",")} onChange={(event) => selectFiles(event.target.files)} />{view.attachmentCounter || view.shortcutHint ? <span className="text-[11px] text-slate-400">{view.attachmentCounter ? `${files.length}/${rules.max_files} files` : null}{view.attachmentCounter && view.shortcutHint ? <span aria-hidden="true"> &middot; </span> : null}{view.shortcutHint ? shortcutHint : null}</span> : null}</> : view.shortcutHint ? <span className="text-[11px] text-slate-400">{shortcutHint}</span> : null}</div>
                <div className="flex items-center gap-3">{view.characterCount ? <span className="text-[11px] text-slate-400">{message.length.toLocaleString()}/{maxLength.toLocaleString()}</span> : null}{files.length && view.clearAttachments ? <button type="button" onClick={() => onFilesChange?.([])} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600"><X size={13} />Clear</button> : null}{actions || <Button type="submit" size="sm" disabled={sending || !canSubmit} className={cn(internal ? "bg-amber-600 text-white hover:bg-amber-700" : "", classNames.submit)}>{sending ? <RefreshCw size={14} className="animate-spin" /> : internal ? <Lock size={14} /> : <Send size={14} />}{sending ? "Sending..." : internal ? "Add note" : "Send reply"}</Button>}</div>
            </div>
        </form>
    );
}

function formatBytes(bytes) {
    const value = Number(bytes || 0);
    if (!value) return "";
    const units = ["B", "KB", "MB", "GB"];
    const unit = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
    const size = value / 1024 ** unit;
    return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}
