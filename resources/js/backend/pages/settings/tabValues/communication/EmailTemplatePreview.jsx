import { Monitor, Smartphone } from "lucide-react";
import { useMemo, useState } from "react";

import { AppModal } from "@backend/modal/AppModal";

import { renderSampleTemplate } from "./emailTemplateVariables";

function previewDocument(body, design) {
    const content = String(body || "")
        .replaceAll("{{email_header}}", design?.preview_header || design?.header || "")
        .replaceAll("{{email_footer}}", design?.preview_footer || design?.footer || "");

    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;color:#172033;font-family:Arial,Helvetica,sans-serif;line-height:1.7;">${renderSampleTemplate(content)}</body></html>`;
}

export default function EmailTemplatePreview({ open, onClose, subject, body, design }) {
    const [device, setDevice] = useState("desktop");
    const document = useMemo(() => previewDocument(body, design), [body, design]);

    return (
        <AppModal
            openModal={open}
            onClose={onClose}
            title="Email preview"
            subTitle="Preview uses sample data. The real email uses each recipient's details."
            maxWidth="w-[min(94vw,980px)] max-w-[980px]"
        >
            <div className="space-y-4 p-1">
                <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Subject</p>
                        <p className="truncate text-sm font-semibold text-slate-900">
                            {renderSampleTemplate(subject) || "No subject"}
                        </p>
                    </div>
                    <div className="inline-flex w-fit rounded-md border border-slate-200 bg-white p-1">
                        {[
                            { value: "desktop", label: "Desktop", icon: Monitor },
                            { value: "mobile", label: "Mobile", icon: Smartphone },
                        ].map((option) => {
                            const Icon = option.icon;
                            const active = device === option.value;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => setDevice(option.value)}
                                    className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium ${active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}
                                >
                                    <Icon className="size-3.5" />
                                    {option.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="overflow-auto rounded-lg border border-slate-200 bg-slate-200/60 p-3 sm:p-5">
                    <iframe
                        title="Email template preview"
                        sandbox=""
                        srcDoc={document}
                        className={`mx-auto block h-[560px] bg-white shadow-sm transition-[width] ${device === "mobile" ? "w-[390px] max-w-full" : "w-full"}`}
                    />
                </div>
            </div>
        </AppModal>
    );
}
