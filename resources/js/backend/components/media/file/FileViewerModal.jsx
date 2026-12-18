import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";

export default function FileViewerModal({ files = [], initialIndex = 0, open = false, onClose }) {
    const normalizedFiles = useMemo(() => files.map(normalizeFile).filter((file) => file.url), [files]);
    const [activeIndex, setActiveIndex] = useState(initialIndex);
    const activeFile = normalizedFiles[activeIndex] || null;
    const hasNavigation = normalizedFiles.length > 1;

    useEffect(() => {
        if (open) setActiveIndex(Math.min(initialIndex, Math.max(0, normalizedFiles.length - 1)));
    }, [initialIndex, normalizedFiles.length, open]);

    useEffect(() => {
        if (!open || !hasNavigation) return undefined;

        const navigate = (event) => {
            if (event.key === "ArrowLeft") setActiveIndex((current) => previousIndex(current, normalizedFiles.length));
            if (event.key === "ArrowRight") setActiveIndex((current) => nextIndex(current, normalizedFiles.length));
        };

        window.addEventListener("keydown", navigate);

        return () => window.removeEventListener("keydown", navigate);
    }, [hasNavigation, normalizedFiles.length, open]);

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose?.()}>
            <DialogContent overlayClassName="z-[10000]" className="z-[10001] h-[min(760px,calc(100vh-2rem))] w-[min(1100px,calc(100vw-2rem))] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0" showCloseButton={false}>
                <DialogHeader className="border-b px-4 py-3">
                    <div className="flex min-w-0 items-center justify-between gap-3">
                        <div className="min-w-0">
                            <DialogTitle className="truncate text-base font-semibold text-slate-800">{activeFile?.name || "File viewer"}</DialogTitle>
                            {hasNavigation ? <p className="mt-1 text-xs text-slate-500">{activeIndex + 1} of {normalizedFiles.length}</p> : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                            {activeFile ? <IconLink href={activeFile.url} title="Download file" download={activeFile.name}><Download size={16} /></IconLink> : null}
                            {activeFile ? <IconLink href={activeFile.url} title="Open externally"><ExternalLink size={16} /></IconLink> : null}
                            <button type="button" title="Close file viewer" className="inline-flex size-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800" onClick={onClose}>
                                <X size={18} />
                            </button>
                        </div>
                    </div>
                </DialogHeader>

                <div className="relative flex min-h-0 items-center justify-center overflow-hidden bg-slate-100 p-4">
                    {activeFile ? <FilePreview file={activeFile} /> : <p className="text-sm text-slate-500">No file available.</p>}
                    {hasNavigation ? (
                        <>
                            <NavigationButton direction="previous" onClick={() => setActiveIndex((current) => previousIndex(current, normalizedFiles.length))} />
                            <NavigationButton direction="next" onClick={() => setActiveIndex((current) => nextIndex(current, normalizedFiles.length))} />
                        </>
                    ) : null}
                </div>

                <div className="flex items-center justify-between gap-3 border-t bg-white px-4 py-3 text-xs text-slate-500">
                    <span className="min-w-0 truncate">{[activeFile?.type, activeFile?.size].filter(Boolean).join(" - ") || "File"}</span>
                    {hasNavigation ? <span className="shrink-0">Use arrow keys to navigate</span> : null}
                </div>
            </DialogContent>
        </Dialog>
    );
}

function FilePreview({ file }) {
    if (file.previewType === "image") {
        return <img src={file.url} alt={file.name} className="max-h-full max-w-full rounded-md object-contain shadow-sm" />;
    }

    if (file.previewType === "pdf") {
        return <iframe src={file.url} title={file.name} className="h-full w-full rounded-md border bg-white" />;
    }

    return (
        <div className="flex max-w-md flex-col items-center rounded-md border border-dashed border-slate-300 bg-white px-8 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-md bg-slate-100 text-slate-500"><FileText size={26} /></span>
            <p className="mt-4 max-w-full truncate text-sm font-semibold text-slate-800">{file.name}</p>
            <p className="mt-1 text-xs text-slate-500">Preview is not available for this file type.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
                <FileLink href={file.url} download={file.name} icon={Download}>Download</FileLink>
                <FileLink href={file.url} icon={ExternalLink}>Open Externally</FileLink>
            </div>
        </div>
    );
}

function NavigationButton({ direction, onClick }) {
    const previous = direction === "previous";
    const Icon = previous ? ChevronLeft : ChevronRight;

    return (
        <button type="button" title={`${previous ? "Previous" : "Next"} file`} className={`absolute top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md border bg-white/95 text-slate-700 shadow-sm hover:bg-white ${previous ? "left-4" : "right-4"}`} onClick={onClick}>
            <Icon size={20} />
        </button>
    );
}

function IconLink({ children, download, href, title }) {
    return <a href={href} download={download} target="_blank" rel="noreferrer" title={title} className="inline-flex size-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800">{children}</a>;
}

function FileLink({ children, download, href, icon: Icon }) {
    return <a href={href} download={download} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Icon size={15} />{children}</a>;
}

function normalizeFile(file = {}) {
    const url = file.url || file.path || "";
    const name = file.name || file.original_name || file.label || fileNameFromUrl(url);
    const type = file.mime_type || file.type || "";
    const extension = fileExtension(name || url);

    return {
        ...file,
        name: name || "File",
        previewType: type.startsWith("image/") || /^(avif|bmp|gif|jpe?g|png|svg|webp)$/.test(extension) ? "image" : type.includes("pdf") || extension === "pdf" ? "pdf" : "unsupported",
        type: type || (extension ? `${extension.toUpperCase()} file` : "File"),
        url,
    };
}

function fileNameFromUrl(url) {
    const name = String(url).split("?")[0].split("/").filter(Boolean).pop();

    try {
        return decodeURIComponent(name || "File");
    } catch {
        return name || "File";
    }
}

function fileExtension(name) {
    const parts = String(name || "").toLowerCase().split(".");

    return parts.length > 1 ? parts.pop() : "";
}

function previousIndex(current, total) {
    return current <= 0 ? total - 1 : current - 1;
}

function nextIndex(current, total) {
    return current >= total - 1 ? 0 : current + 1;
}
