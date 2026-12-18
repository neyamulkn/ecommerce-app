import { FileText, Paperclip, X } from "lucide-react";

const defaultLimits = {
    allowed_extensions: ["pdf", "jpg", "jpeg", "png", "webp", "txt", "csv", "docx", "xlsx"],
    max_files: 5,
    max_file_mb: 5,
};

export default function AttachmentPicker({ files, limits = defaultLimits, onChange, onError }) {
    const policy = { ...defaultLimits, ...limits };
    const allowed = policy.allowed_extensions.map((extension) => extension.toLowerCase());
    const accept = allowed.map((extension) => `.${extension}`).join(",");

    const addFiles = (fileList) => {
        const selected = Array.from(fileList || []);
        if (!selected.length) return;

        const combined = [...files, ...selected];
        const error = validateAttachments(combined, policy);
        if (error) {
            onError?.(error);
            return;
        }

        onError?.("");
        onChange(combined);
    };

    return (
        <div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">
                <Paperclip size={17} /> Attach files
                <input
                    type="file"
                    multiple
                    accept={accept}
                    className="hidden"
                    onChange={(event) => {
                        addFiles(event.target.files);
                        event.target.value = "";
                    }}
                />
            </label>
            <p className="mt-2 text-xs text-slate-400">
                Up to {policy.max_files} files · {policy.max_file_mb} MB each · {allowed.join(", ").toUpperCase()}
            </p>
            {files.length ? (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {files.map((file, index) => (
                        <li key={`${file.name}-${file.size}-${index}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                            <FileText size={16} className="shrink-0 text-blue-600" />
                            <span className="min-w-0 flex-1 truncate text-slate-700" title={file.name}>{file.name}</span>
                            <span className="shrink-0 text-xs text-slate-400">{formatBytes(file.size)}</span>
                            <button type="button" title={`Remove ${file.name}`} onClick={() => onChange(files.filter((_, fileIndex) => fileIndex !== index))} className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><X size={14} /></button>
                        </li>
                    ))}
                </ul>
            ) : null}
        </div>
    );
}

export function validateAttachments(files, limits = defaultLimits) {
    const policy = { ...defaultLimits, ...limits };
    if (files.length > policy.max_files) return `You can attach up to ${policy.max_files} files.`;

    const allowed = policy.allowed_extensions.map((extension) => extension.toLowerCase());
    const maxBytes = Number(policy.max_file_mb) * 1024 * 1024;
    for (const file of files) {
        const extension = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
        if (!allowed.includes(extension)) return `${file.name}: this file type is not allowed.`;
        if (!file.size) return `${file.name}: empty files are not allowed.`;
        if (file.size > maxBytes) return `${file.name}: file size must not exceed ${policy.max_file_mb} MB.`;
    }

    return "";
}

export function AttachmentLinks({ attachments = [], onDownload, downloadingId }) {
    if (!attachments.length) return null;

    return (
        <div className="mt-3 flex flex-wrap gap-2">
            {attachments.map((attachment) => (
                <button
                    key={attachment.id}
                    type="button"
                    disabled={downloadingId === attachment.id}
                    onClick={() => onDownload(attachment)}
                    title={`Download ${attachment.file_name}`}
                    className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
                >
                    <Paperclip size={13} />
                    <span className="truncate">{attachment.file_name}</span>
                    <span className="text-slate-400">{formatBytes(attachment.file_size)}</span>
                </button>
            ))}
        </div>
    );
}

function formatBytes(bytes) {
    const size = Number(bytes || 0);
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
