import { FileText, X } from "lucide-react";

export default function AttachmentComposer({
    attachments = [],
    className = "",
    onRemove,
    uploadItems = [],
    variant = "tiles",
}) {
    if (attachments.length === 0 && uploadItems.length === 0) {
        return null;
    }

    const isList = variant === "list";
    const wrapperClassName = isList
        ? "space-y-2 rounded-md border border-slate-100 bg-slate-50 p-2"
        : "flex flex-wrap gap-2 rounded-md border border-slate-100 bg-slate-50 p-2";

    return (
        <div className={`${wrapperClassName} ${className}`}>
            {uploadItems.map((item) => (
                <AttachmentComposerItem
                    key={item.id}
                    item={normalizeComposerItem(item)}
                    onRemove={item.onRemove}
                    variant={variant}
                />
            ))}
            {attachments.map((attachment) => (
                <AttachmentComposerItem
                    key={attachment.url || attachment.id || attachment.name}
                    item={normalizeComposerItem(attachment, true)}
                    onRemove={onRemove ? () => onRemove(attachment) : null}
                    variant={variant}
                />
            ))}
        </div>
    );
}

function AttachmentComposerItem({ item, onRemove, variant }) {
    if (variant === "list") {
        return (
            <div className="flex min-w-0 items-center gap-2 rounded-md border border-slate-100 bg-white p-2 text-xs shadow-sm">
                <AttachmentPreview item={item} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-700">{item.name}</span>
                    <span
                        className={`block truncate ${item.status === "error" ? "text-red-500" : "text-slate-400"}`}
                    >
                        {item.statusText || item.meta}
                    </span>
                    {item.isUploading ? <ProgressBar item={item} variant="list" /> : null}
                </span>
                {onRemove ? (
                    <button
                        type="button"
                        title={item.isUploading ? "Cancel upload" : "Remove attachment"}
                        className="shrink-0 rounded p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                        onClick={onRemove}
                    >
                        <X size={13} />
                    </button>
                ) : null}
            </div>
        );
    }

    return (
        <div
            className="relative flex w-20 shrink-0 flex-col items-center overflow-hidden rounded-md border border-slate-100 bg-white p-2 text-center shadow-sm"
            title={item.name}
        >
            {onRemove ? (
                <button
                    type="button"
                    title={item.isUploading ? "Cancel upload" : "Remove attachment"}
                    onClick={onRemove}
                    className="absolute right-1 top-1 z-10 inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-slate-400 shadow-sm transition hover:bg-red-50 hover:text-red-600"
                >
                    <X size={13} />
                </button>
            ) : null}
            <AttachmentPreview item={item} />
            <p
                className={`mt-2 w-full truncate text-[11px] font-medium ${item.status === "error" ? "text-red-500" : "text-slate-500"}`}
            >
                {item.statusText || item.meta}
            </p>
            <ProgressBar item={item} variant="tile" />
        </div>
    );
}

function AttachmentPreview({ item }) {
    if (item.previewUrl) {
        return (
            <img
                src={item.previewUrl}
                alt={item.name}
                className="h-10 w-12 shrink-0 rounded-md border border-slate-200 bg-white object-cover"
                loading="lazy"
            />
        );
    }

    return (
        <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500">
            <FileText size={15} />
            <span className="mt-0.5 max-w-9 truncate text-[10px] font-semibold uppercase leading-none text-slate-500">
                {item.extension || "FILE"}
            </span>
        </span>
    );
}

function ProgressBar({ item, variant = "tile" }) {
    const progressClassName =
        item.status === "error" ? "bg-red-500" : item.isUploading ? "bg-sky-500" : "bg-emerald-500";
    const visibleProgress = item.isUploading ? Math.max(item.progress || 0, 35) : 100;
    const wrapperClassName =
        variant === "list"
            ? "mt-2 block h-1 overflow-hidden rounded-full bg-slate-100"
            : "absolute inset-x-0 bottom-0 h-1 bg-slate-100";

    return (
        <span className={wrapperClassName}>
            <span
                className={`block h-full transition-all ${progressClassName}`}
                style={{ width: `${visibleProgress}%` }}
            />
        </span>
    );
}

function normalizeComposerItem(item = {}, completed = false) {
    const name = item.name || item.original_name || fileNameFromUrl(item.url || item.path || "");
    const extension = (
        item.extension || fileExtension(name || item.url || item.path || "")
    ).toUpperCase();
    const type = item.type || item.mime_type || "";
    const previewUrl =
        item.preview_url || item.thumb_url || (isImageAttachment(item, name, type) ? item.url : "");
    const progress = item.status === "error" ? 100 : Number(item.progress || 0);
    const isUploading = !completed && ["pending", "uploading", "error"].includes(item.status);
    const statusText =
        item.status === "error"
            ? "Failed"
            : isUploading
              ? progress > 0
                  ? `${progress}%`
                  : "Uploading"
              : "";

    return {
        extension: extension || "FILE",
        isUploading,
        meta: [extension ? `${extension} file` : "FILE", item.size || ""]
            .filter(Boolean)
            .join(" - "),
        name: name || "Attachment",
        previewUrl,
        progress,
        status: item.status || (completed ? "complete" : ""),
        statusText,
    };
}

function isImageAttachment(item, name, type) {
    return (
        String(type || "").startsWith("image/") ||
        /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(String(item.url || item.path || name || ""))
    );
}

function fileNameFromUrl(url = "") {
    const cleanUrl = String(url).split("?")[0];
    const fileName = cleanUrl.split("/").filter(Boolean).pop();

    if (!fileName) {
        return "Attachment";
    }

    try {
        return decodeURIComponent(fileName);
    } catch {
        return fileName;
    }
}

function fileExtension(name = "") {
    const extension = String(name || "")
        .split(".")
        .pop();

    return extension && extension !== name ? extension.toLowerCase().slice(0, 8) : "";
}
