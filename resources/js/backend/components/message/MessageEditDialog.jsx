import { FileText, Paperclip, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import AttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import { Button } from "@backend/components/ui/button";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@backend/components/ui/dialog";

const defaultLimits = {
    allowed_extensions: ["pdf", "jpg", "jpeg", "png", "webp", "txt", "csv", "docx", "xlsx"],
    max_files: 5,
    max_file_mb: 5,
};

export default function MessageEditDialog({
    busy = false,
    description = "",
    limits,
    message,
    onClose,
    onSave,
    open = false,
    supportsAttachments = true,
}) {
    const fileInputRef = useRef(null);
    const [body, setBody] = useState("");
    const [files, setFiles] = useState([]);
    const [removedAttachmentIds, setRemovedAttachmentIds] = useState([]);
    const [validationError, setValidationError] = useState("");
    const rules = useMemo(() => ({ ...defaultLimits, ...(limits || {}) }), [limits]);
    const attachments = message?.attachments || [];
    const visibleAttachments = attachments.filter(
        (attachment) => !removedAttachmentIds.includes(attachment.id),
    );
    const bodyLength = body.trim().length;
    const finalAttachmentCount = visibleAttachments.length + files.length;
    const canSave = bodyLength >= 2 || (bodyLength === 0 && finalAttachmentCount > 0);

    useEffect(() => {
        if (!open) return;
        setBody(message?.body ?? message?.message ?? "");
        setFiles([]);
        setRemovedAttachmentIds([]);
        setValidationError("");
    }, [message, open]);

    const selectFiles = (selectedFiles) => {
        const incoming = Array.from(selectedFiles || []);
        const available = Math.max(0, Number(rules.max_files) - finalAttachmentCount);
        const allowed = new Set(
            (rules.allowed_extensions || []).map((extension) => String(extension).toLowerCase()),
        );
        const maxBytes = Number(rules.max_file_mb) * 1024 * 1024;
        const accepted = incoming.slice(0, available).filter((file) => {
            const extension = file.name.split(".").pop()?.toLowerCase() || "";
            if (!allowed.has(extension) || !file.size || file.size > maxBytes) {
                setValidationError(file.name + ": unsupported type or maximum size is " + rules.max_file_mb + " MB.");
                return false;
            }

            return !files.some(
                (current) => current.name === file.name
                    && current.size === file.size
                    && current.lastModified === file.lastModified,
            );
        });

        if (incoming.length > available) {
            setValidationError("A message can contain up to " + rules.max_files + " files.");
        } else if (accepted.length === incoming.length) {
            setValidationError("");
        }

        setFiles((current) => [...current, ...accepted]);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const uploadItems = files.map((file, index) => ({
        file,
        id: [file.name, file.size, file.lastModified, index].join("-"),
        name: file.name,
        size: formatBytes(file.size),
        type: file.type,
    }));

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && !busy && onClose?.()}>
            <DialogContent className="w-[min(560px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle>Edit message</DialogTitle>
                    {description ? <DialogDescription>{description}</DialogDescription> : null}
                </DialogHeader>

                <textarea
                    autoFocus
                    maxLength={10000}
                    rows={5}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder="Write a message or keep at least one attachment"
                    className="w-full resize-y rounded-xl border border-slate-200 px-3.5 py-3 text-sm leading-6 outline-none focus:border-cPrimary500 focus:ring-2 focus:ring-cPrimary100 dark:border-slate-700 dark:bg-cDarkBody"
                />

                {supportsAttachments && visibleAttachments.length ? (
                    <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-500">Current attachments</p>
                        <div className="flex flex-wrap gap-2">
                            {visibleAttachments.map((attachment) => (
                                <div key={attachment.id} title={attachment.file_name || attachment.name} className="flex max-w-56 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs">
                                    <FileText size={14} className="shrink-0 text-slate-400" />
                                    <span className="min-w-0 flex-1 truncate">{attachment.file_name || attachment.name || "Attachment"}</span>
                                    <button type="button" title="Remove attachment" onClick={() => setRemovedAttachmentIds((current) => [...current, attachment.id])} className="shrink-0 text-slate-400 hover:text-red-600"><X size={13} /></button>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : null}

                {supportsAttachments && uploadItems.length ? (
                    <AttachmentComposer
                        attachments={uploadItems}
                        onRemove={(item) => setFiles((current) => current.filter((file) => file !== item.file))}
                        variant="tiles"
                    />
                ) : null}

                {supportsAttachments ? (
                    <div className="flex items-center justify-between gap-3">
                        <button type="button" disabled={busy || finalAttachmentCount >= Number(rules.max_files)} onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 disabled:opacity-50">
                            <Paperclip size={14} />Add files
                        </button>
                        <span className="text-[11px] text-slate-400">{finalAttachmentCount}/{rules.max_files} files</span>
                        <input ref={fileInputRef} type="file" hidden multiple accept={(rules.allowed_extensions || []).map((extension) => "." + extension).join(",")} onChange={(event) => selectFiles(event.target.files)} />
                    </div>
                ) : null}

                {validationError ? <p className="text-sm font-medium text-rose-600">{validationError}</p> : null}

                <DialogFooter>
                    <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
                    <Button type="button" disabled={busy || !canSave} onClick={() => onSave?.({
                        body: body.trim(),
                        files,
                        removeAttachmentIds: removedAttachmentIds,
                    })}>{busy ? "Saving..." : "Save changes"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function formatBytes(bytes) {
    const value = Number(bytes || 0);
    if (!value) return "";
    if (value < 1024) return value + " B";
    if (value < 1048576) return Math.round(value / 1024) + " KB";

    return (value / 1048576).toFixed(1) + " MB";
}