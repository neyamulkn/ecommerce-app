import { Download, FileText } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";
import { toastNotify } from "@backend/utils/toast";

import { b2bWholesaleService } from "../services/b2bWholesaleService";

const inputClass =
    "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";

export default function B2BWholesaleApplicationReviewModal({
    open,
    application,
    groups,
    saving,
    onClose,
    onSubmit,
}) {
    const [groupId, setGroupId] = useState("");
    const [note, setNote] = useState("");
    const [errors, setErrors] = useState({});

    useEffect(() => {
        if (!open) return;
        setGroupId(String(application?.requested_group?.id || groups?.[0]?.id || ""));
        setNote(application?.review_note || "");
        setErrors({});
    }, [open, application, groups]);

    if (!application) return null;
    const closed = ["approved", "withdrawn"].includes(application.status);

    const submit = async (status) => {
        setErrors({});
        try {
            await onSubmit?.({
                status,
                customer_group_id: groupId ? Number(groupId) : null,
                review_note: note || null,
            });
        } catch (error) {
            const validation = error.response?.data?.errors || {};
            setErrors(
                Object.fromEntries(
                    Object.entries(validation).map(([field, messages]) => [
                        field,
                        Array.isArray(messages) ? messages[0] : messages,
                    ])
                )
            );
        }
    };

    const download = async (document) => {
        try {
            const response = await b2bWholesaleService.applicationDocument(
                application.id,
                document.id
            );
            const url = URL.createObjectURL(response.data);
            const link = window.document.createElement("a");
            link.href = url;
            link.download = document.file_name;
            link.click();
            URL.revokeObjectURL(url);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to download document.");
        }
    };

    const footer = closed ? (
        <Button type="button" variant="outline" onClick={onClose}>
            Close
        </Button>
    ) : (
        <div className="flex w-full flex-wrap justify-end gap-2">
            <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => submit("in_review")}
            >
                Mark in review
            </Button>
            <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => submit("information_required")}
            >
                Request information
            </Button>
            <Button
                type="button"
                variant="outline"
                className="text-red-600"
                disabled={saving}
                onClick={() => submit("rejected")}
            >
                Reject
            </Button>
            <Button type="button" disabled={saving} onClick={() => submit("approved")}>
                {saving ? "Saving..." : "Approve & activate"}
            </Button>
        </div>
    );

    return (
        <AppModal
            openModal={open}
            onClose={onClose}
            title={`Review ${application.application_number}`}
            subTitle="Verify the business and assign the correct wholesale group."
            maxWidth="sm:max-w-[900px]"
            footer={footer}
        >
            <div className="space-y-5 py-1">
                <section className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-slate-700">
                    <Detail label="Business" value={application.company_name} />
                    <Detail label="Business type" value={application.business_type} capitalize />
                    <Detail label="Customer" value={application.customer?.name} />
                    <Detail
                        label="Contact"
                        value={application.customer?.phone || application.customer?.email}
                    />
                    <Detail label="Registration no." value={application.company_registration_no} />
                    <Detail label="Trade license" value={application.trade_license_no} />
                    <Detail label="Tax / VAT no." value={application.tax_no} />
                    <Detail
                        label="Expected monthly purchase"
                        value={application.expected_monthly_purchase}
                    />
                    <Detail
                        label="Location"
                        value={[
                            application.address,
                            application.city,
                            application.state,
                            application.country,
                        ]
                            .filter(Boolean)
                            .join(", ")}
                        className="sm:col-span-2"
                    />
                    <Detail
                        label="Business details"
                        value={application.business_details}
                        className="sm:col-span-2"
                    />
                </section>

                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <h3 className="mb-3 text-sm font-semibold">Documents</h3>
                    {application.documents?.length ? (
                        <div className="space-y-2">
                            {application.documents.map((document) => (
                                <div
                                    key={document.id}
                                    className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60"
                                >
                                    <FileText size={17} className="text-slate-400" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium">
                                            {document.file_name}
                                        </p>
                                        <p className="text-xs capitalize text-slate-400">
                                            {document.type.replaceAll("_", " ")}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        title="Download document"
                                        onClick={() => download(document)}
                                    >
                                        <Download size={16} />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-slate-500">No documents submitted.</p>
                    )}
                </section>

                {!closed ? (
                    <section className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-slate-700">
                        <Field label="Wholesale customer group" error={errors.customer_group_id}>
                            <select
                                className={inputClass}
                                value={groupId}
                                onChange={(event) => setGroupId(event.target.value)}
                            >
                                <option value="">Select a group</option>
                                {groups.map((group) => (
                                    <option key={group.id} value={group.id}>
                                        {group.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field
                            label="Review note"
                            error={errors.review_note}
                            className="sm:col-span-2"
                        >
                            <textarea
                                rows={3}
                                className={`${inputClass} py-2`}
                                value={note}
                                onChange={(event) => setNote(event.target.value)}
                                placeholder="Required when requesting information or rejecting"
                            />
                        </Field>
                        {errors.status ? (
                            <p className="text-sm text-red-600 sm:col-span-2">{errors.status}</p>
                        ) : null}
                    </section>
                ) : null}
            </div>
        </AppModal>
    );
}

function Detail({ label, value, className = "", capitalize = false }) {
    return (
        <div className={className}>
            <p className="text-xs font-medium text-slate-400">{label}</p>
            <p className={`mt-1 whitespace-pre-wrap text-sm ${capitalize ? "capitalize" : ""}`}>
                {value || "—"}
            </p>
        </div>
    );
}

function Field({ label, error, className = "", children }) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-sm font-semibold">{label}</span>
            {children}
            {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
        </label>
    );
}
