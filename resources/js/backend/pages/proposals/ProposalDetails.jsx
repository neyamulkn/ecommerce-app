import {
    ArrowLeft,
    Ban,
    CalendarClock,
    Check,
    Copy,
    Download,
    Eye,
    FileCheck2,
    GitBranchPlus,
    History,
    Pencil,
    Send,
    Trash2,
    X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import RichTextContent from "@backend/components/text-editor/RichTextContent";
import ActivityTimeline from "@backend/components/timeline/ActivityTimeline";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { proposalService } from "@backend/services/proposalService";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import {
    CancelProposalModal,
    ConvertProposalModal,
    ExtendProposalModal,
    SendProposalModal,
} from "./components/ProposalWorkflowModals";
import { ConvertQuotationModal } from '../quotations/components/QuotationWorkflowModals';

const statusClass = {
    draft: "bg-slate-100 text-slate-700",
    sent: "bg-sky-100 text-sky-700",
    viewed: "bg-cyan-100 text-cyan-700",
    accepted: "bg-emerald-100 text-emerald-700",
    rejected: "bg-rose-100 text-rose-700",
    expired: "bg-amber-100 text-amber-800",
    cancelled: "bg-slate-200 text-slate-700",
    converted: "bg-violet-100 text-violet-700",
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

function TextSection({ title, children }) {
    if (!children) return null;
    return (
        <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">{title}</h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{children}</p>
        </div>
    );
}

export default function ProposalDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const can = useCan();
    const canEdit = can("proposals-edit");
    const confirm = useConfirmAlertModalHook();
    const [proposal, setProposal] = useState(null);
    const [working, setWorking] = useState(false);
    const [modal, setModal] = useState(null);
    const load = useCallback(
        () =>
            proposalService
                .show(id)
                .then(setProposal)
                .catch((error) => toastNotify.error(firstError(error, "Unable to load proposal."))),
        [id]
    );
    useEffect(() => {
        load();
    }, [load]);

    const run = async (operation, success, fallback, close = true) => {
        setWorking(true);
        try {
            const result = await operation();
            if (result) setProposal(result);
            if (close) setModal(null);
            toastNotify.success(success);
            return result;
        } catch (error) {
            toastNotify.error(firstError(error, fallback));
            return null;
        } finally {
            setWorking(false);
        }
    };
    const changeStatus = (status) =>
        run(
            () => proposalService.changeStatus(id, status),
            `Proposal marked ${status}.`,
            "Unable to update proposal."
        );
    const cancelProposal = (reason) =>
        run(
            () => proposalService.cancel(id, reason),
            "Proposal cancelled. It can now be deleted if no longer required.",
            "Unable to cancel proposal."
        );
    const send = (email) =>
        run(
            () => proposalService.send(id, email),
            "Proposal emailed successfully.",
            "Unable to send proposal."
        );
    const extend = (date) =>
        run(
            () => proposalService.extend(id, date),
            "Proposal validity updated.",
            "Unable to update validity."
        );
    const revise = async () => {
        const revision = await run(
            () => proposalService.revise(id),
            "Draft revision created.",
            "Unable to create revision.",
            false
        );
        if (revision) navigate(ROUTES.proposal.edit(revision.id));
    };
    const convert = async (payload) => {
        const quotation = await run(
            () => proposalService.convert(id, payload),
            "Quotation created from accepted proposal.",
            "Unable to convert proposal.",
            false
        );
        if (quotation) navigate(ROUTES.quotation.details(quotation.id));
    };
    const createInvoice = async (payload) => {
        const invoice = await run(
            () => proposalService.convertToInvoice(id, payload),
            'Invoice created from accepted proposal.',
            'Unable to convert proposal to invoice.',
            false
        );
        if (invoice) navigate(ROUTES.invoice.details(invoice.id));
    };
    const remove = async () => {
        const isCancelled = proposal.status === "cancelled";
        const accepted = await confirm.configAlertModal({
            title: isCancelled ? "Delete Cancelled Proposal" : "Delete Draft Proposal",
            message: `Delete ${proposal.proposal_no}?${proposal.revised_from_id ? " Its previous version will be restored automatically." : " This removes it from the proposal list."}`,
            type: "danger",
            confirmText: "Delete Proposal",
            cancelText: "Keep Proposal",
        });
        if (!accepted) return;
        try {
            await proposalService.remove(id);
            toastNotify.success("Proposal deleted.");
            navigate(ROUTES.proposal.list, { replace: true });
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to delete proposal."));
        } finally {
            confirm.handleAlertClose();
        }
    };
    const copyLink = async () => {
        try {
            await copyText(proposal.review_url);
            toastNotify.success("Customer review link copied.");
        } catch {
            toastNotify.error("Unable to copy customer link.");
        }
    };

    if (!proposal)
        return (
            <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">
                Loading proposal...
            </div>
        );

    return (
        <div className="min-h-screen">
            <div className="mx-auto w-full">
                <header className="mb-5 w-full rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
                    <div className="min-w-0">
                        <div className="flex min-w-0 gap-3">
                            <button
                                type="button"
                                title="Back to proposals"
                                onClick={() => navigate(ROUTES.proposal.list)}
                                className="mt-1 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                            >
                                <ArrowLeft size={17} />
                            </button>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="break-words text-2xl font-bold text-slate-900">
                                        {proposal.proposal_no}
                                    </h1>
                                    <span
                                        className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusClass[proposal.status] || statusClass.draft}`}
                                    >
                                        {proposal.status}
                                    </span>
                                </div>
                                <p className="mt-1 break-words font-semibold text-slate-700">
                                    {proposal.title}
                                </p>
                                <p className="mt-0.5 break-words text-sm text-slate-500">
                                    Prepared for {proposal.billing_name}. This is a solution
                                    offer—not yet a quotation or payment request.
                                </p>
                            </div>
                        </div>
                        <div className="mt-4 flex w-full flex-wrap gap-1.5 border-t border-slate-100 pt-4 [&>button]:h-9 [&>button]:w-auto [&>button]:justify-center [&>button]:px-2.5 [&>button]:text-xs">
                            <button
                                disabled={working}
                                onClick={() =>
                                    run(
                                        () => proposalService.previewPdf(id),
                                        "Proposal opened.",
                                        "Unable to preview PDF.",
                                        false
                                    )
                                }
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700"
                            >
                                <Eye size={15} /> Preview PDF
                            </button>
                            <button
                                disabled={working}
                                onClick={() =>
                                    run(
                                        () => proposalService.downloadPdf(id, proposal.proposal_no),
                                        "Proposal downloaded.",
                                        "Unable to download PDF.",
                                        false
                                    )
                                }
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700"
                            >
                                <Download size={15} /> Download
                            </button>
                            {proposal.review_url &&
                            !["draft", "cancelled", "superseded"].includes(proposal.status) ? (
                                <button
                                    disabled={working}
                                    onClick={copyLink}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700"
                                >
                                    <Copy size={15} /> Customer Link
                                </button>
                            ) : null}
                            {proposal.status === "draft" && canEdit ? (
                                <>
                                    <button
                                        onClick={() => navigate(ROUTES.proposal.edit(id))}
                                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700"
                                    >
                                        <Pencil size={15} /> Edit Draft
                                    </button>
                                    {can("proposals-delete") ? (
                                        <button
                                            onClick={remove}
                                            className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600"
                                        >
                                            <Trash2 size={15} /> Delete
                                        </button>
                                    ) : null}
                                    <button
                                        disabled={working}
                                        onClick={() => setModal("send")}
                                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white"
                                    >
                                        <Send size={15} /> Send Proposal
                                    </button>
                                </>
                            ) : null}
                            {["sent", "viewed", "expired"].includes(proposal.status) && canEdit ? (
                                <button
                                    onClick={() => setModal("extend")}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 text-sm font-semibold text-sky-700"
                                >
                                    <CalendarClock size={15} /> Update Validity
                                </button>
                            ) : null}
                            {["sent", "viewed"].includes(proposal.status) && canEdit ? (
                                <>
                                    <button
                                        onClick={() => changeStatus("rejected")}
                                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600"
                                    >
                                        <X size={15} /> Reject
                                    </button>
                                    <button
                                        onClick={() => changeStatus("accepted")}
                                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white"
                                    >
                                        <Check size={15} /> Accept
                                    </button>
                                </>
                            ) : null}
                            {proposal.status === "accepted" && !proposal.converted_quotation_id && !proposal.converted_invoice_id && canEdit ? (
                                <>
                                {can("quotations-create") ? (
                                <button
                                    onClick={() =>
                                        proposal.items?.length
                                            ? setModal("convert")
                                            : navigate(
                                                  `${ROUTES.quotation.create}?proposal_id=${proposal.id}`
                                              )
                                    }
                                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white"
                                >
                                    <FileCheck2 size={15} /> Create Quotation
                                </button>
                                ) : null}
                                {proposal.items?.length && can("invoices-create") ? (
                                    <button
                                        onClick={() => setModal("invoice")}
                                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white"
                                    >
                                        <FileCheck2 size={15} /> Create Invoice
                                    </button>
                                ) : null}
                                </>
                            ) : null}
                            {["sent", "viewed", "rejected", "expired"].includes(
                                proposal.status
                            ) &&
                            !proposal.next_revision &&
                            canEdit ? (
                                <button
                                    onClick={revise}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white"
                                >
                                    <GitBranchPlus size={15} /> Create Revision
                                </button>
                            ) : null}
                            {["sent", "viewed", "accepted", "rejected", "expired"].includes(
                                proposal.status
                            ) && canEdit ? (
                                <button
                                    disabled={working}
                                    onClick={() => setModal("cancel")}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                                >
                                    <Ban size={15} /> Cancel Proposal
                                </button>
                            ) : null}
                            {proposal.status === "cancelled" && can("proposals-delete") ? (
                                <button
                                    disabled={working}
                                    onClick={remove}
                                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                                >
                                    <Trash2 size={15} /> Delete
                                </button>
                            ) : null}
                            {proposal.converted_quotation_id ? (
                                <button
                                    onClick={() =>
                                        navigate(
                                            ROUTES.quotation.details(
                                                proposal.converted_quotation_id
                                            )
                                        )
                                    }
                                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white"
                                >
                                    <FileCheck2 size={15} /> View Quotation
                                </button>
                            ) : null}
                            {proposal.converted_invoice_id ? (
                                <button
                                    onClick={() =>
                                        navigate(ROUTES.invoice.details(proposal.converted_invoice_id))
                                    }
                                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white"
                                >
                                    <FileCheck2 size={15} /> View Invoice
                                </button>
                            ) : null}
                        </div>
                    </div>
                </header>

                <div className="mx-auto max-w-6xl">
                    {proposal.status === "superseded" ? (
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
                            <div>
                                <p className="font-semibold">This version has been superseded.</p>
                                <p className="text-xs">
                                    It remains read-only for audit history. Use the latest revision
                                    for customer decisions.
                                </p>
                            </div>
                            {proposal.next_revision ? (
                                <button
                                    onClick={() =>
                                        navigate(ROUTES.proposal.details(proposal.next_revision.id))
                                    }
                                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-violet-600 px-3 font-semibold text-white"
                                >
                                    <History size={15} /> View Revision{" "}
                                    {proposal.next_revision.revision_no}
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                    {proposal.status === "cancelled" ? (
                        <div className="mb-5 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700">
                            <p className="font-semibold">This proposal has been cancelled.</p>
                            <p className="mt-0.5 text-xs">
                                It is read-only and cannot be sent, accepted, revised, or converted.
                                The cancellation reason is available in the activity history.
                            </p>
                        </div>
                    ) : null}
                    {proposal.previous_revision ? (
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
                            <div>
                                <p className="font-semibold">Revision {proposal.revision_no}</p>
                                <p className="text-xs text-slate-500">
                                    Created from {proposal.previous_revision.proposal_no}; the
                                    previous version remains available for audit.
                                </p>
                            </div>
                            <button
                                onClick={() =>
                                    navigate(ROUTES.proposal.details(proposal.previous_revision.id))
                                }
                                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 font-semibold text-slate-700"
                            >
                                <History size={15} /> Previous Version
                            </button>
                        </div>
                    ) : null}

                    <div className="space-y-5">
                        <main className="min-w-0 space-y-5">
                            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="grid gap-5 sm:grid-cols-2">
                                    <div>
                                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                            Prepared For
                                        </p>
                                        <h2 className="mt-1 text-lg font-bold text-slate-900">
                                            {proposal.billing_name}
                                        </h2>
                                        <p className="text-sm text-slate-500">
                                            {proposal.billing_email || proposal.billing_phone}
                                        </p>
                                        <p className="mt-1 whitespace-pre-line text-sm text-slate-500">
                                            {proposal.billing_address}
                                        </p>
                                    </div>
                                    <dl className="grid grid-cols-2 gap-3 text-sm sm:text-right">
                                        <div>
                                            <dt className="text-slate-500">Proposal Date</dt>
                                            <dd className="font-semibold">
                                                {formatDate(proposal.proposal_date)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-slate-500">Valid Until</dt>
                                            <dd className="font-semibold">
                                                {formatDate(proposal.expiry_date)}
                                            </dd>
                                        </div>
                                        {proposal.expected_start_date ? (
                                            <div>
                                                <dt className="text-slate-500">Expected Start</dt>
                                                <dd className="font-semibold">
                                                    {formatDate(proposal.expected_start_date)}
                                                </dd>
                                            </div>
                                        ) : null}
                                        {proposal.reference_no ? (
                                            <div>
                                                <dt className="text-slate-500">
                                                    Customer Reference
                                                </dt>
                                                <dd className="font-semibold">
                                                    {proposal.reference_no}
                                                </dd>
                                            </div>
                                        ) : null}
                                    </dl>
                                </div>
                            </section>
                            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                <RichTextContent
                                    value={proposal.content}
                                    className="break-words text-sm leading-6 text-slate-700"
                                />
                            </section>
                            {proposal.terms ? (
                                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                    <h2 className="text-xs font-bold uppercase tracking-wide text-slate-400">
                                        Terms & Conditions
                                    </h2>
                                    <RichTextContent
                                        value={proposal.terms}
                                        className="mt-2 break-words text-sm leading-6 text-slate-700"
                                    />
                                </section>
                            ) : null}
                            {proposal.items?.length ? (
                                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                    <div className="border-b px-5 py-4">
                                        <h2 className="font-bold text-slate-900">
                                            Investment & Pricing
                                        </h2>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                                                <tr>
                                                    <th className="px-5 py-3 text-left">Item</th>
                                                    <th className="px-3 py-3 text-right">Qty</th>
                                                    <th className="px-3 py-3 text-left">Unit</th>
                                                    <th className="px-3 py-3 text-right">Rate</th>
                                                    <th className="px-3 py-3 text-right">Discount</th>
                                                    <th className="px-5 py-3 text-right">Amount</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {proposal.items.map((item) => (
                                                    <tr key={item.id}>
                                                        <td className="px-5 py-3">
                                                            <span className="font-medium">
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
                                                                proposal.currency
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-3 text-right">
                                                            {formatCurrency(
                                                                item.discount_amount,
                                                                proposal.currency
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-3 text-right font-semibold">
                                                            {formatCurrency(
                                                                item.total,
                                                                proposal.currency
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            ) : null}
                        </main>
                        {proposal.customer_note || proposal.internal_note ? (
                            <aside className="min-w-0 space-y-4">
                                {proposal.customer_note ? (
                                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                        <TextSection title="Customer Note">
                                            {proposal.customer_note}
                                        </TextSection>
                                    </div>
                                ) : null}
                                {proposal.internal_note ? (
                                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
                                        <TextSection title="Internal Note">
                                            {proposal.internal_note}
                                        </TextSection>
                                        <p className="mt-2 text-xs text-amber-700">
                                            Staff only; excluded from customer PDF and email.
                                        </p>
                                    </div>
                                ) : null}
                            </aside>
                        ) : null}
                    </div>
                    <ActivityTimeline
                        className="mt-5"
                        items={proposal.activities || []}
                        title="Proposal Activity"
                        description="Created, sent, viewed, decisions, revisions, validity and conversion history."
                        emptyMessage="No proposal activity has been recorded yet."
                        variant="compact"
                    />
                </div>
            </div>
            <SendProposalModal
                open={modal === "send"}
                proposal={proposal}
                saving={working}
                onClose={() => setModal(null)}
                onSend={send}
                onMarkSent={() => changeStatus("sent")}
            />
            <ExtendProposalModal
                open={modal === "extend"}
                proposal={proposal}
                saving={working}
                onClose={() => setModal(null)}
                onSubmit={extend}
            />
            <CancelProposalModal
                open={modal === "cancel"}
                proposal={proposal}
                saving={working}
                onClose={() => setModal(null)}
                onSubmit={cancelProposal}
            />
            <ConvertProposalModal
                open={modal === "convert"}
                proposal={proposal}
                saving={working}
                onClose={() => setModal(null)}
                onSubmit={convert}
            />
            <ConvertQuotationModal
                open={modal === "invoice"}
                quotation={{ ...proposal, quotation_no: proposal.proposal_no }}
                saving={working}
                onClose={() => setModal(null)}
                onSubmit={createInvoice}
            />
            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
