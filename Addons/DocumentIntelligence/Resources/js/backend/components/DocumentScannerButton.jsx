import { CheckCircle2, FileUp, Loader2, ScanLine } from "lucide-react";
import { useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";
import { toastNotify } from "@backend/utils/toast";
import { documentIntelligenceService } from "../services/documentIntelligenceService.js";

const CONTROL_CLASS = "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-cPrimary400 focus:ring-2 focus:ring-cPrimary100";

const FIELD_LABELS = {
    passport: [
        ["first_name", "First Name"],
        ["last_name", "Last Name"],
        ["passport_number", "Passport No"],
        ["nationality", "Nationality"],
        ["date_of_birth", "Date of Birth"],
        ["gender", "Gender"],
        ["issue_date", "Issue Date"],
        ["expiry_date", "Expiry Date"],
        ["place_of_issue", "Place of Issue"],
    ],
    nid: [
        ["name", "Name"],
        ["nid_number", "NID Number"],
        ["date_of_birth", "Date of Birth"],
        ["father_name", "Father's Name"],
        ["mother_name", "Mother's Name"],
        ["address", "Address"],
    ],
    driving_license: [
        ["name", "Name"],
        ["license_number", "License Number"],
        ["issue_date", "Issue Date"],
        ["expiry_date", "Expiry Date"],
        ["date_of_birth", "Date of Birth"],
        ["address", "Address"],
    ],
};

const DATE_FIELDS = new Set(["date_of_birth", "dob", "birth_date", "issue_date", "expiry_date"]);
const GENDER_FIELDS = new Set(["gender", "sex"]);

const GENDER_OPTIONS = [
    { value: "", label: "Select gender" },
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
    { value: "other", label: "Other" },
];

function normalizeReviewData(data = {}) {
    return Object.entries(data || {}).reduce((carry, [field, value]) => {
        if (DATE_FIELDS.has(field)) {
            carry[field] = normalizeDateInput(value);
        } else if (GENDER_FIELDS.has(field)) {
            carry[field] = normalizeGenderInput(value);
        } else {
            carry[field] = value ?? "";
        }

        return carry;
    }, {});
}

function normalizeDateInput(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

    const compact = raw.match(/^(\d{2})(\d{2})(\d{4})$/);
    if (compact) return `${compact[3]}-${compact[2]}-${compact[1]}`;

    const dateFirst = raw.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})$/);
    if (dateFirst) {
        const year = dateFirst[3].length === 2 ? `20${dateFirst[3]}` : dateFirst[3];
        return `${year}-${dateFirst[2].padStart(2, "0")}-${dateFirst[1].padStart(2, "0")}`;
    }

    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);

    return raw;
}

function normalizeGenderInput(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (["m", "male"].includes(raw)) return "male";
    if (["f", "female"].includes(raw)) return "female";
    if (["o", "other", "x"].includes(raw)) return "other";

    return raw;
}

function ReviewField({ field, label, value, onChange }) {
    if (GENDER_FIELDS.has(field)) {
        return (
            <label className="block">
                <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">{label}</span>
                <select className={CONTROL_CLASS} value={value || ""} onChange={(event) => onChange(event.target.value)}>
                    {GENDER_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
            </label>
        );
    }

    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">{label}</span>
            <input
                type={DATE_FIELDS.has(field) ? "date" : "text"}
                className={CONTROL_CLASS}
                value={value || ""}
                onChange={(event) => onChange(DATE_FIELDS.has(field) ? normalizeDateInput(event.target.value) : event.target.value)}
            />
        </label>
    );
}

/**
 * Reusable "Scan Document" trigger: upload -> OCR -> editable review -> apply to caller's form.
 * OCR output is never applied automatically; the staff member must review/edit and confirm.
 */
export default function DocumentScannerButton({
    moduleName,
    documentType = "passport",
    referenceType = null,
    referenceId = null,
    label = "Scan Document",
    buttonProps = {},
    onExtracted,
}) {
    const [open, setOpen] = useState(false);
    const [file, setFile] = useState(null);
    const [scanning, setScanning] = useState(false);
    const [applying, setApplying] = useState(false);
    const [scan, setScan] = useState(null);
    const [reviewData, setReviewData] = useState(null);

    const reset = () => {
        setFile(null);
        setScan(null);
        setReviewData(null);
    };

    const close = () => {
        if (scanning || applying) return;
        setOpen(false);
        reset();
    };

    const runScan = async () => {
        if (!file) {
            toastNotify.error("Choose a passport/document image first.");
            return;
        }

        const payload = new FormData();
        payload.append("file", file);
        payload.append("module_name", moduleName);
        payload.append("document_type", documentType);
        if (referenceType) payload.append("reference_type", referenceType);
        if (referenceId) payload.append("reference_id", referenceId);

        setScanning(true);
        try {
            const response = await documentIntelligenceService.scan(payload, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            const result = response.data?.data;
            setScan(result);
            setReviewData(normalizeReviewData(result?.parsed_data || {}));
            toastNotify.success(response.data?.message || "Document scanned. Please review before applying.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to scan the document. Please try again or enter details manually.");
        } finally {
            setScanning(false);
        }
    };

    const applyToForm = async () => {
        if (!scan?.id) return;

        setApplying(true);
        try {
            await documentIntelligenceService.review(scan.id, reviewData);
            onExtracted?.(reviewData, documentType);
            toastNotify.success("Extracted fields applied to the form. Please double-check before saving.");
            setOpen(false);
            reset();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to apply the reviewed data.");
        } finally {
            setApplying(false);
        }
    };

    const fieldDefs = FIELD_LABELS[documentType] || null;

    return (
        <>
            <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => setOpen(true)} {...buttonProps}>
                <ScanLine size={15} />{label}
            </Button>

            <AppModal
                openModal={open}
                onClose={close}
                title="Scan Document (OCR)"
                subTitle="Upload a clear photo of the document. Review the extracted fields before applying them to the form."
                maxWidth="sm:max-w-[640px]"
                footer={(
                    <>
                        <Button type="button" variant="outline" onClick={close} disabled={scanning || applying}>Cancel</Button>
                        {scan ? (
                            <Button type="button" onClick={applyToForm} disabled={applying}>{applying ? "Applying..." : "Apply to Form"}</Button>
                        ) : (
                            <Button type="button" onClick={runScan} disabled={scanning || !file}>{scanning ? "Scanning..." : "Scan Now"}</Button>
                        )}
                    </>
                )}
            >
                <div className="space-y-4">
                    {!scan ? (
                        <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center transition hover:bg-slate-50">
                            <FileUp size={22} className="text-slate-500" />
                            <span className="mt-2 text-sm font-medium text-slate-700">{file ? file.name : "Click to choose an image or PDF"}</span>
                            <span className="mt-0.5 text-[11px] text-slate-400">JPG, PNG, WEBP or PDF, up to 10 MB</span>
                            <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,.bmp,.tiff,.pdf"
                                className="sr-only"
                                onChange={(event) => setFile(event.target.files?.[0] || null)}
                                disabled={scanning}
                            />
                        </label>
                    ) : null}

                    {scanning ? (
                        <div className="flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-slate-50 py-6 text-sm text-slate-600">
                            <Loader2 size={16} className="animate-spin" />Reading document with OCR...
                        </div>
                    ) : null}

                    {scan && reviewData ? (
                        <div className="rounded-md border border-emerald-200 bg-emerald-50/60 p-3">
                            <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                                <CheckCircle2 size={16} />
                                Scan complete{scan.confidence ? ` - ${scan.confidence}% confidence` : ""}. Review and correct any field below.
                            </div>
                        </div>
                    ) : null}

                    {scan && reviewData ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                            {fieldDefs
                                ? fieldDefs.map(([field, fieldLabel]) => (
                                    <ReviewField
                                        key={field}
                                        field={field}
                                        label={fieldLabel}
                                        value={reviewData[field]}
                                        onChange={(value) => setReviewData((current) => ({ ...current, [field]: value }))}
                                    />
                                ))
                                : Object.entries(reviewData.fields || {}).map(([field, value]) => (
                                    <ReviewField
                                        key={field}
                                        field={field}
                                        label={field.replace(/_/g, " ")}
                                        value={value}
                                        onChange={(nextValue) => setReviewData((current) => ({
                                            ...current,
                                            fields: { ...(current.fields || {}), [field]: nextValue },
                                        }))}
                                    />
                                ))}
                        </div>
                    ) : null}
                </div>
            </AppModal>
        </>
    );
}
