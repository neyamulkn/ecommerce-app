import { Paperclip, Settings2, X } from "lucide-react";
import { Link } from "react-router-dom";

import MiniTextEditor from "@backend/components/text-editor/MiniTextEditor";

function inputClass() {
    return "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/20";
}

function Field({ label, children, asLabel = true }) {
    const Wrapper = asLabel ? "label" : "div";

    return (
        <Wrapper className="block text-sm font-medium text-slate-700">
            <span>{label}</span>
            <div className="mt-1">{children}</div>
        </Wrapper>
    );
}

export default function InvoiceNotesSection({ customerNote, internalNote, terms, attachments = [], existingAttachments = [], showAttachments = true, showTerms = showAttachments, showCustomerNote = true, showInternalNote = true, showTitle = true, internalNoteAfterTerms = false, internalNoteOptional = false, richTerms = false, termsSettingsUrl = "", onChange }) {
    const hasBothNotes = showCustomerNote && showInternalNote;
    const sectionTitle = hasBothNotes
        ? "Terms and Notes"
        : showInternalNote && showTerms
            ? (internalNoteAfterTerms ? "Terms and Internal Note" : "Internal Note and Terms")
            : showInternalNote
                ? "Internal Note"
                : "Terms and Notes";
    const internalNoteField = showInternalNote ? (
        <Field label={`Internal Note${internalNoteOptional ? " (Optional)" : ""}`}>
            <textarea
                rows={3}
                value={internalNote || ""}
                className={inputClass()}
                placeholder="Only visible to staff"
                onChange={(event) => onChange?.({ internalNote: event.target.value })}
            />
        </Field>
    ) : null;
    const addFiles = (fileList) => {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        onChange?.({ attachments: [...attachments, ...files] });
    };

    const removeFile = (index) => {
        onChange?.({ attachments: attachments.filter((_, fileIndex) => fileIndex !== index) });
    };

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            {showTitle ? <h3 className="mb-4 text-sm font-bold text-slate-900">{sectionTitle}</h3> : null}
            {showTerms ? <div className={`${showTitle || showCustomerNote || (showInternalNote && !internalNoteAfterTerms) ? "mb-4" : ""} relative`}>
                <Field label="Terms & Conditions" asLabel={!richTerms}>
                    {richTerms ? (
                        <MiniTextEditor
                            value={terms || ""}
                            placeholder="Payment terms, refund terms or service conditions"
                            minHeight={120}
                            maxHeight={440}
                            resizable
                            semanticHtml
                            onChange={(value) => onChange?.({ terms: value })}
                        />
                    ) : (
                        <textarea
                            rows={3}
                            value={terms || ""}
                            className={inputClass()}
                            placeholder="Payment terms, refund terms or service conditions"
                            onChange={(event) => onChange?.({ terms: event.target.value })}
                        />
                    )}
                </Field>
                {termsSettingsUrl ? (
                    <Link
                        to={termsSettingsUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="Manage default terms in Finance Settings"
                        className="absolute right-0 top-0 inline-flex items-center gap-1 text-xs font-medium text-cPrimary600 hover:text-cPrimary700 hover:underline"
                    >
                        <Settings2 size={13} />
                        Default terms
                    </Link>
                ) : null}
            </div> : null}
            {showCustomerNote || (showInternalNote && !internalNoteAfterTerms) ? <div className={`grid gap-4 ${hasBothNotes ? "sm:grid-cols-2" : ""}`}>
                {showCustomerNote ? <Field label="Customer Note">
                    <textarea
                        rows={3}
                        value={customerNote || ""}
                        className={inputClass()}
                        placeholder="Visible to the customer on the invoice"
                        onChange={(event) => onChange?.({ customerNote: event.target.value })}
                    />
                </Field> : null}
                {!internalNoteAfterTerms ? internalNoteField : null}
            </div> : null}


            {internalNoteAfterTerms ? <div className="mt-4">{internalNoteField}</div> : null}

            {showAttachments ? <div className="mt-4">
                <span className="block text-sm font-medium text-slate-700">Attachments</span>
                <label className="mt-1 flex w-fit cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                    <Paperclip size={16} />
                    Attach files
                    <input type="file" multiple className="hidden" onChange={(event) => addFiles(event.target.files)} />
                </label>

                {existingAttachments.length > 0 ? (
                    <ul className="mt-3 space-y-1 text-sm text-slate-600">
                        {existingAttachments.map((file) => (
                            <li key={file.id}>
                                <a href={file.url} target="_blank" rel="noreferrer" className="text-cPrimary600 hover:underline">
                                    {file.file_name}
                                </a>
                            </li>
                        ))}
                    </ul>
                ) : null}

                {attachments.length > 0 ? (
                    <ul className="mt-3 space-y-1">
                        {attachments.map((file, index) => (
                            <li key={`${file.name}-${index}`} className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-1.5 text-sm text-slate-700">
                                <span className="truncate">{file.name}</span>
                                <button type="button" onClick={() => removeFile(index)} className="text-slate-400 hover:text-rose-600">
                                    <X size={14} />
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : null}
            </div> : null}
        </div>
    );
}
