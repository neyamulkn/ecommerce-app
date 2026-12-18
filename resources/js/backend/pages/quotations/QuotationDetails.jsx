import {
    ArrowLeft,
    Ban,
    CalendarClock,
    Check,
    Copy,
    Download,
    Eye,
    FileText,
    GitBranchPlus,
    History,
    Pencil,
    ReceiptText,
    Send,
    Trash2,
    X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import RichTextContent from "@backend/components/text-editor/RichTextContent";
import ActivityTimeline from "@backend/components/timeline/ActivityTimeline";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { quotationService } from "@backend/services/quotationService";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import {
    CancelQuotationModal,
    ConvertQuotationModal,
    ExtendQuotationModal,
    SendQuotationModal,
} from "./components/QuotationWorkflowModals";

const statusClass = {
    draft: "bg-slate-100 text-slate-700",
    sent: "bg-sky-100 text-sky-700",
    viewed: "bg-cyan-100 text-cyan-700",
    accepted: "bg-emerald-100 text-emerald-700",
    rejected: "bg-rose-100 text-rose-700",
    expired: "bg-amber-100 text-amber-800",
    converted: "bg-violet-100 text-violet-700",
    cancelled: "bg-slate-200 text-slate-700",
    superseded: "bg-slate-200 text-slate-600",
};

const firstError = (error, fallback) =>
    error.response?.data?.message ||
    Object.values(error.response?.data?.errors || {})[0]?.[0] ||
    fallback;

async function copyText(value) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);

    const input = document.createElement("textarea");
    input.value = value;
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.appendChild(input);
    input.select();
    document.execCommand("copy");
    input.remove();
}

export default function QuotationDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [quotation, setQuotation] = useState(null);
    const [working, setWorking] = useState(false);
    const [modal, setModal] = useState(null);
    const [formErrors, setFormErrors] = useState({});

    const load = useCallback(
        () =>
            quotationService
                .show(id)
                .then(setQuotation)
                .catch((error) =>
                    toastNotify.error(firstError(error, "Unable to load quotation."))
                ),
        [id]
    );
    useEffect(() => {
        load();
    }, [load]);

    const validity = useMemo(() => {
        if (!quotation?.expiry_date || !["sent", "viewed", "expired"].includes(quotation.status))
            return null;
        const days = Math.ceil(
            (new Date(`${quotation.expiry_date}T23:59:59`) - new Date()) / 86_400_000
        );
        if (quotation.status === "expired" || days < 0)
            return {
                tone: "rose",
                text: "This quotation has expired. Extend its validity before the customer accepts it.",
            };
        if (days <= 3)
            return {
                tone: "amber",
                text:
                    days === 0
                        ? "This quotation expires today."
                        : `This quotation expires in ${days} day${days === 1 ? "" : "s"}.`,
            };
        return null;
    }, [quotation]);

    const run = async (operation, success, fallback, closeModal = true) => {
        setWorking(true);
        setFormErrors({});
        try {
            const result = await operation();
            if (result) setQuotation(result);
            if (closeModal) setModal(null);
            toastNotify.success(success);
            return result;
        } catch (error) {
            setFormErrors(error.response?.data?.errors || {});
            toastNotify.error(firstError(error, fallback));
            return null;
        } finally {
            setWorking(false);
        }
    };

    const changeStatus = (next) =>
        run(
            () => quotationService.changeStatus(id, next),
            `Quotation marked ${next}.`,
            "Unable to update quotation."
        );
    const send = (email) =>
        run(
            () => quotationService.send(id, email),
            "Quotation emailed successfully.",
            "Unable to send quotation."
        );
    const extend = (date) =>
        run(
            () => quotationService.extend(id, date),
            "Quotation validity updated.",
            "Unable to update validity."
        );
    const convert = async (payload) => {
        const invoice = await run(
            () => quotationService.convert(id, payload),
            "Invoice created from quotation.",
            "Unable to convert quotation.",
            false
        );
        if (invoice) navigate(ROUTES.invoice.details(invoice.id));
    };
    const revise = async () => {
        const revision = await run(
            () => quotationService.revise(id),
            "Draft revision created. Update it before sending to the customer.",
            "Unable to create quotation revision.",
            false
        );
        if (revision) navigate(ROUTES.quotation.edit(revision.id));
    };
    const cancelQuotation = (reason) =>
        run(
            () => quotationService.cancel(id, reason),
            "Quotation cancelled. It can now be deleted if no longer required.",
            "Unable to cancel quotation."
        );
    const remove = async () => {
        const isCancelled = quotation.status === "cancelled";
        const accepted = await confirm.configAlertModal({
            title: isCancelled ? "Delete Cancelled Quotation" : "Delete Draft Quotation",
            message: `Delete ${quotation.quotation_no}?${quotation.revised_from_id ? " Its previous version will be restored automatically." : " This removes it from the quotation list."}`,
            type: "danger",
            confirmText: "Delete Quotation",
            cancelText: "Keep Quotation",
        });
        if (!accepted) return;
        try {
            await quotationService.remove(id);
            toastNotify.success("Quotation deleted.");
            navigate(ROUTES.quotation.list, { replace: true });
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to delete quotation."));
        } finally {
            confirm.handleAlertClose();
        }
    };
    const preview = () =>
        run(
            () => quotationService.previewPdf(id),
            "Quotation opened for preview.",
            "Unable to open quotation PDF.",
            false
        );
    const download = () =>
        run(
            () => quotationService.downloadPdf(id, quotation.quotation_no),
            "Quotation PDF downloaded.",
            "Unable to download quotation PDF.",
            false
        );
    const copyCustomerLink = async () => {
        try {
            await copyText(quotation.review_url);
            toastNotify.success("Customer review link copied.");
        } catch {
            toastNotify.error("Unable to copy the customer link.");
        }
    };

    if (!quotation)
        return (
            <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">
                Loading quotation...
            </div>
        );

    return (
        <div className="min-h-screen">
            <header className="mb-5 w-full rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
                <div className="min-w-0">
                    <div className="flex min-w-0 gap-3">
                        <button
                            type="button"
                            aria-label="Back to quotations"
                            onClick={() => navigate(ROUTES.quotation.list)}
                            className="mt-1 rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                        >
                            <ArrowLeft size={17} />
                        </button>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="break-words text-2xl font-bold text-slate-900">
                                    {quotation.quotation_no}
                                </h1>
                                <span
                                    className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusClass[quotation.status] || statusClass.draft}`}
                                >
                                    {quotation.status}
                                </span>
                            </div>
                            <p className="mt-1 break-words font-medium text-slate-700">
                                {quotation.subject || "Price quotation"}
                            </p>
                            <p className="mt-0.5 break-words text-sm text-slate-500">
                                Prepared for {quotation.billing_name}. After acceptance, convert it
                                directly to an invoice.
                            </p>
                        </div>
                    </div>
                    <div className="mt-4 flex w-full flex-wrap gap-1.5 border-t border-slate-100 pt-4 [&>button]:h-9 [&>button]:w-auto [&>button]:justify-center [&>button]:px-2.5 [&>button]:text-xs">
                        <button
                            disabled={working}
                            onClick={preview}
                            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Eye size={15} /> Preview PDF
                        </button>
                        <button
                            disabled={working}
                            onClick={download}
                            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download size={15} /> Download
                        </button>
                        {quotation.review_url &&
                        !["draft", "cancelled", "superseded"].includes(quotation.status) ? (
                            <button
                                disabled={working}
                                onClick={copyCustomerLink}
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Copy size={15} /> Copy Customer Link
                            </button>
                        ) : null}
                        {quotation.status === "draft" && can("quotations-edit") ? (
                            <button
                                onClick={() => navigate(ROUTES.quotation.edit(id))}
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Pencil size={15} /> Edit Draft
                            </button>
                        ) : null}
                        {quotation.status === "draft" && can("quotations-delete") ? (
                            <button
                                disabled={working}
                                onClick={remove}
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                            >
                                <Trash2 size={15} /> Delete
                            </button>
                        ) : null}
                        {quotation.status === "draft" && can("quotations-edit") ? (
                            <button
                                disabled={working}
                                onClick={() => setModal("send")}
                                className="inline-flex h-10 items-center gap-2 rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white"
                            >
                                <Send size={15} /> Send Quotation
                            </button>
                        ) : null}
                        {["sent", "viewed", "expired"].includes(quotation.status) && can("quotations-edit") ? (
                            <button
                                disabled={working}
                                onClick={() => setModal("extend")}
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 text-sm font-semibold text-sky-700"
                            >
                                <CalendarClock size={15} /> Update Validity
                            </button>
                        ) : null}
                        {["sent", "viewed"].includes(quotation.status) && can("quotations-edit") ? (
                            <>
                                <button
                                    disabled={working}
                                    onClick={() => changeStatus("rejected")}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600"
                                >
                                    <X size={15} /> Reject
                                </button>
                                <button
                                    disabled={working}
                                    onClick={() => changeStatus("accepted")}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white"
                                >
                                    <Check size={15} /> Accept
                                </button>
                            </>
                        ) : null}
                        {quotation.status === "accepted" && can("quotations-edit") && can("invoices-create") ? (
                            <button
                                disabled={working}
                                onClick={() => setModal("convert")}
                                className="inline-flex h-10 items-center gap-2 rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white"
                            >
                                <ReceiptText size={15} /> Convert to Invoice
                            </button>
                        ) : null}
                        {["sent", "viewed", "accepted", "rejected", "expired"].includes(
                            quotation.status
                        ) && !quotation.next_revision && can("quotations-edit") ? (
                            <button
                                disabled={working}
                                onClick={revise}
                                className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white"
                            >
                                <GitBranchPlus size={15} /> Create Revision
                            </button>
                        ) : null}
                        {["sent", "viewed", "accepted", "rejected", "expired"].includes(
                            quotation.status
                        ) && can("quotations-edit") ? (
                            <button
                                disabled={working}
                                onClick={() => setModal("cancel")}
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                            >
                                <Ban size={15} /> Cancel Quotation
                            </button>
                        ) : null}
                        {quotation.status === "cancelled" && can("quotations-delete") ? (
                            <button
                                disabled={working}
                                onClick={remove}
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                            >
                                <Trash2 size={15} /> Delete
                            </button>
                        ) : null}
                        {quotation.converted_invoice_id ? (
                            <button
                                onClick={() =>
                                    navigate(ROUTES.invoice.details(quotation.converted_invoice_id))
                                }
                                className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white"
                            >
                                <FileText size={15} /> View Invoice
                            </button>
                        ) : null}
                    </div>
                </div>
            </header>

            <div className="mx-auto max-w-6xl">
                {validity ? (
                    <div
                        className={`mb-5 rounded-lg border px-4 py-3 text-sm font-medium ${validity.tone === "rose" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}
                    >
                        {validity.text}
                    </div>
                ) : null}

                {quotation.status === "superseded" ? (
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
                        <div>
                            <p className="font-semibold">This version has been superseded.</p>
                            <p className="mt-0.5 text-xs text-violet-700">
                                It remains read-only for audit history. Use the newer revision for
                                customer decisions.
                            </p>
                        </div>
                        {quotation.next_revision ? (
                            <button
                                type="button"
                                onClick={() =>
                                    navigate(ROUTES.quotation.details(quotation.next_revision.id))
                                }
                                className="inline-flex h-9 items-center gap-2 rounded-lg bg-violet-600 px-3 font-semibold text-white"
                            >
                                <History size={15} /> View Revision{" "}
                                {quotation.next_revision.revision_no}
                            </button>
                        ) : null}
                    </div>
                ) : null}
                {quotation.status === "cancelled" ? (
                    <div className="mb-5 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700">
                        <p className="font-semibold">This quotation has been cancelled.</p>
                        <p className="mt-0.5 text-xs">
                            It is read-only and cannot be sent, accepted, revised, or converted. The
                            cancellation reason is available in the activity history.
                        </p>
                    </div>
                ) : null}
                {quotation.previous_revision ? (
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
                        <div>
                            <p className="font-semibold text-slate-800">
                                Revision {quotation.revision_no}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Created from {quotation.previous_revision.quotation_no}; the
                                previous version remains available for audit.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() =>
                                navigate(ROUTES.quotation.details(quotation.previous_revision.id))
                            }
                            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700"
                        >
                            <History size={15} /> Previous Version
                        </button>
                    </div>
                ) : null}

                <div className="space-y-5">
                    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="grid gap-5 border-b border-slate-200 p-5 sm:grid-cols-2">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                    Prepared For
                                </p>
                                <h2 className="mt-1 text-lg font-bold text-slate-900">
                                    {quotation.billing_name}
                                </h2>
                                <p className="text-sm text-slate-500">
                                    {quotation.billing_email ||
                                        quotation.billing_phone ||
                                        "No contact supplied"}
                                </p>
                                <p className="mt-1 whitespace-pre-line text-sm text-slate-500">
                                    {quotation.billing_address}
                                </p>
                            </div>
                            <dl className="grid grid-cols-2 gap-3 text-sm sm:text-right">
                                <div>
                                    <dt className="text-slate-500">Quotation Date</dt>
                                    <dd className="font-semibold text-slate-800">
                                        {formatDate(quotation.issue_date)}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-slate-500">Valid Until</dt>
                                    <dd className="font-semibold text-slate-800">
                                        {quotation.expiry_date ? formatDate(quotation.expiry_date) : "Open validity"}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-slate-500">Next Step</dt>
                                    <dd className="font-semibold capitalize text-slate-800">
                                        Create invoice
                                    </dd>
                                </div>
                                {quotation.service_date ? (
                                    <div>
                                        <dt className="text-slate-500">Expected Service</dt>
                                        <dd className="font-semibold text-slate-800">
                                            {formatDate(quotation.service_date)}
                                        </dd>
                                    </div>
                                ) : null}
                                {quotation.reference_no ? (
                                    <div className={quotation.service_date ? "" : "col-span-2"}>
                                        <dt className="text-slate-500">Customer Reference</dt>
                                        <dd className="font-semibold text-slate-800">
                                            {quotation.reference_no}
                                        </dd>
                                    </div>
                                ) : null}
                            </dl>
                        </div>
                        {quotation.content ? (
                            <div className="border-b border-slate-200 p-5">
                                <h2 className="font-bold text-slate-900">Quotation Details</h2>
                                <RichTextContent
                                    value={quotation.content}
                                    className="mt-3 break-words text-sm text-slate-600"
                                />
                            </div>
                        ) : null}
                        {quotation.terms ? (
                            <div className="border-b border-slate-200 p-5">
                                <h2 className="font-bold text-slate-900">Terms & Conditions</h2>
                                <RichTextContent
                                    value={quotation.terms}
                                    className="mt-3 break-words text-sm text-slate-600"
                                />
                            </div>
                        ) : null}
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                                    <tr>
                                        <th className="px-5 py-3">Item</th>
                                        <th className="px-3 py-3 text-right">Qty</th>
                                        <th className="px-3 py-3">Unit</th>
                                        <th className="px-3 py-3 text-right">Rate</th>
                                        <th className="px-3 py-3 text-right">Discount</th>
                                        <th className="px-5 py-3 text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(quotation.items || []).map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-5 py-3">
                                                <span className="font-medium text-slate-800">
                                                    {item.title}
                                                </span>
                                                {item.description ? (
                                                    <span className="block text-xs text-slate-500">
                                                        {item.description}
                                                    </span>
                                                ) : null}
                                            </td>
                                            <td className="px-3 py-3 text-right">
                                                {item.quantity}
                                            </td>
                                            <td className="px-3 py-3">{item.unit}</td>
                                            <td className="px-3 py-3 text-right">
                                                {formatCurrency(
                                                    item.unit_price,
                                                    quotation.currency
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-right">
                                                {formatCurrency(
                                                    item.discount_amount,
                                                    quotation.currency
                                                )}
                                            </td>
                                            <td className="px-5 py-3 text-right font-semibold">
                                                {formatCurrency(item.total, quotation.currency)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {quotation.customer_note || quotation.internal_note ? (
                        <aside className="min-w-0 space-y-4">
                            {quotation.customer_note ? (
                                <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-sm">
                                    <h3 className="font-bold text-slate-900">Customer Note</h3>
                                    <p className="mt-1 whitespace-pre-line text-slate-600">
                                        {quotation.customer_note}
                                    </p>
                                </div>
                            ) : null}
                            {quotation.internal_note ? (
                                <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm">
                                    <h3 className="font-bold text-amber-900">Internal Note</h3>
                                    <p className="mt-1 whitespace-pre-line text-amber-800">
                                        {quotation.internal_note}
                                    </p>
                                    <p className="mt-2 text-xs text-amber-700">
                                        Visible to staff only; excluded from PDF and email.
                                    </p>
                                </div>
                            ) : null}
                        </aside>
                    ) : null}
                </div>

                <ActivityTimeline
                    className="mt-5"
                    items={quotation.activities || []}
                    title="Quotation Activity"
                    description="Created, sent, viewed, customer decisions, validity changes, and conversion history."
                    emptyMessage="No quotation activity has been recorded yet."
                    variant="compact"
                />
            </div>

            <SendQuotationModal
                open={modal === "send"}
                quotation={quotation}
                saving={working}
                onClose={() => setModal(null)}
                onSend={send}
                onMarkSent={() => changeStatus("sent")}
            />
            <ExtendQuotationModal
                open={modal === "extend"}
                quotation={quotation}
                saving={working}
                onClose={() => setModal(null)}
                onSubmit={extend}
            />
            <CancelQuotationModal
                open={modal === "cancel"}
                quotation={quotation}
                saving={working}
                onClose={() => setModal(null)}
                onSubmit={cancelQuotation}
            />
            <ConvertQuotationModal
                open={modal === "convert"}
                quotation={quotation}
                saving={working}
                errors={formErrors}
                onClose={() => setModal(null)}
                onSubmit={convert}
            />
            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
