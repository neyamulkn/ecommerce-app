import {
    ArrowLeft,
    Ban,
    CreditCard,
    Download,
    Pencil,
    Printer,
    Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import InvoiceRelatedExpenses from "@backend/components/finance/InvoiceRelatedExpenses";
import { CollectPaymentModal } from "@backend/components/input/payment";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { invoiceService } from "@backend/services/invoiceService";
import { paymentTransactionService } from "@backend/services/paymentTransactionService";
import { toastNotify } from "@backend/utils/toast";

import InvoiceAdminOverview from "./components/InvoiceAdminOverview";
import { InvoicePaymentActivity } from "./components/InvoicePaymentHistoryModal";
import InvoicePrint from "./components/InvoicePrint";

export default function InvoiceDetails() {
    const { id: invoiceId } = useParams();
    const navigate = useNavigate();
    const can = useCan();
    const [invoice, setInvoice] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [collectOpen, setCollectOpen] = useState(false);
    const [collecting, setCollecting] = useState(false);
    const [collectErrors, setCollectErrors] = useState({});
    const [downloadingPdf, setDownloadingPdf] = useState(false);
    const confirm = useConfirmAlertModalHook();

    const goBack = () => navigate(ROUTES.invoice.list);

    const printInvoice = () => {
        const previousTitle = document.title;
        const invoiceElement = document.getElementById("invoice-print-area");

        if (!invoiceElement) {
            toastNotify.error("Invoice is not ready to print.");
            return;
        }

        const printPortal = document.createElement("div");
        printPortal.id = "invoice-print-portal";
        printPortal.style.display = "none";
        printPortal.appendChild(invoiceElement.cloneNode(true));
        document.body.appendChild(printPortal);

        document.title = `${invoice.invoice_no} - Invoice`;
        document.body.classList.add("invoice-print-mode");

        let cleanupTimer;
        const cleanup = () => {
            window.clearTimeout(cleanupTimer);
            document.body.classList.remove("invoice-print-mode");
            document.title = previousTitle;
            printPortal.remove();
            window.removeEventListener("afterprint", cleanup);
        };

        window.addEventListener("afterprint", cleanup);

        try {
            window.print();
        } catch (error) {
            cleanup();
            throw error;
        }

        cleanupTimer = window.setTimeout(cleanup, 60000);
    };

    const loadInvoice = useCallback(
        async (options = {}) => {
            const signal = options?.signal;
            setLoading(true);
            setError(null);

            try {
                const loadedInvoice = await invoiceService.show(invoiceId, { signal });
                if (!signal?.aborted) setInvoice(loadedInvoice);
            } catch (err) {
                if (!signal?.aborted && err.code !== "ERR_CANCELED") {
                    setError(
                        err.response?.data?.message || err.message || "Unable to load invoice."
                    );
                }
            } finally {
                if (!signal?.aborted) setLoading(false);
            }
        },
        [invoiceId]
    );

    useEffect(() => {
        const controller = new AbortController();
        loadInvoice({ signal: controller.signal });

        return () => controller.abort();
    }, [loadInvoice]);

    const collectPayment = async (payload) => {
        setCollecting(true);
        setCollectErrors({});
        try {
            await paymentTransactionService.collect({
                invoice_id: invoice.id,
                amount: payload.amount,
                method: payload.method,
                paid_at: payload.paid_at,
                reference_no: payload.reference_no || null,
                note: payload.note || null,
                meta: payload.meta,
            });
            toastNotify.success("Payment collected successfully.");
            setCollectOpen(false);
            await loadInvoice();
        } catch (err) {
            if (err.response?.status === 422) {
                setCollectErrors(
                    Object.fromEntries(
                        Object.entries(err.response.data?.errors || {}).map(([field, messages]) => [
                            field,
                            Array.isArray(messages) ? messages[0] : messages,
                        ])
                    )
                );
            }
            toastNotify.error(err.response?.data?.message || "Failed to collect payment.");
        } finally {
            setCollecting(false);
        }
    };

    const cancelInvoice = async () => {
        const confirmed = await confirm.configAlertModal({
            title: "Cancel Invoice",
            message: `Cancel invoice "${invoice.invoice_no}"? All active payments on this invoice will also be cancelled. The invoice will remain available for audit history.`,
            type: "danger",
            confirmText: "Cancel Invoice",
            cancelText: "Keep Invoice",
        });

        if (!confirmed) return;

        try {
            await invoiceService.cancel(invoice.id);
            toastNotify.success("Invoice cancelled successfully.");
            await loadInvoice();
        } catch (cancelError) {
            toastNotify.error(cancelError.response?.data?.message || "Unable to cancel invoice.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const deleteInvoice = async () => {
        const confirmed = await confirm.configAlertModal({
            title: "Delete Invoice",
            message: `Delete invoice "${invoice.invoice_no}"? This cannot be undone.`,
            type: "danger",
            confirmText: "Delete Invoice",
            cancelText: "Keep Invoice",
        });

        if (!confirmed) return;

        try {
            await invoiceService.remove(invoice.id);
            toastNotify.success("Invoice deleted successfully.");
            navigate(ROUTES.invoice.list, { replace: true });
        } catch (deleteError) {
            toastNotify.error(deleteError.response?.data?.message || "Unable to delete invoice.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const downloadPdf = async () => {
        setDownloadingPdf(true);

        try {
            await invoiceService.downloadPdf(invoice.id, invoice.invoice_no);
            toastNotify.success("Invoice PDF downloaded successfully.");
        } catch (downloadError) {
            toastNotify.error(
                downloadError.response?.data?.message || "Unable to download invoice PDF."
            );
        } finally {
            setDownloadingPdf(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">
                Loading invoice...
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-slate-50 p-6">
                <button
                    onClick={goBack}
                    className="mb-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                    <ArrowLeft size={16} /> Back
                </button>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                    {error}
                </div>
            </div>
        );
    }

    const payments = invoice?.payments || [];
    const showPaymentActivity = payments.length > 0;
    const isActive = !["cancelled", "void"].includes(invoice.status);
    const hasCompletedPayment = payments.some((payment) => payment.status === "completed");
    const canEdit = can("invoices-edit") && isActive && (invoice.status === "draft" || !hasCompletedPayment);
    const canCancel = can("invoices-edit") && isActive && (invoice.status !== "draft" || payments.length > 0);
    const canDelete = can("invoices-delete") && (payments.length === 0 || !isActive);

    return (
        <div className="min-h-screen">
            <div className="mx-auto mb-6 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">
                        <button
                            onClick={goBack}
                            title="Back to invoices"
                            className="inline-flex items-center gap-2 text-xs pr-2 text-slate-700 hover:bg-slate-50"
                        >
                            <ArrowLeft size={16} />{" "}
                        </button>
                        {invoice.invoice_no}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Review billing, balances, line items, and payment activity.
                    </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {canEdit ? (
                        <button
                            type="button"
                            title="Edit invoice"
                            onClick={() => navigate(ROUTES.invoice.edit(invoice.id))}
                            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-cPrimary200 bg-white px-3 text-xs font-semibold text-cPrimary700 hover:bg-cPrimary50"
                        >
                            <Pencil size={15} /> Edit
                        </button>
                    ) : null}
                    <button
                        title="Print invoice"
                        onClick={printInvoice}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
                    >
                        <Printer size={15} /> Print
                    </button>
                    <button
                        type="button"
                        title="Download invoice as PDF"
                        onClick={downloadPdf}
                        disabled={downloadingPdf}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        <Download size={15} /> {downloadingPdf ? "Downloading..." : "Save PDF"}
                    </button>
                    {/* <button title="Send invoice by email" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"><Mail size={16} /> Send Email</button> */}
                    {canCancel ? (
                        <button
                            title="Cancel invoice"
                            onClick={cancelInvoice}
                            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700"
                        >
                            <Ban size={15} /> Cancel Invoice
                        </button>
                    ) : null}
                    {canDelete ? (
                        <button
                            title="Delete invoice"
                            onClick={deleteInvoice}
                            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-rose-200 bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                            <Trash2 size={15} /> Delete
                        </button>
                    ) : null}
                    {can("invoices-collect-payment") && isActive && Number(invoice.due_amount || 0) > 0 ? (
                        <button
                            title="Collect invoice payment"
                            onClick={() => setCollectOpen(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white"
                        >
                            <CreditCard size={15} /> Collect Payment
                        </button>
                    ) : null}
                </div>
            </div>

            <div className="mx-auto">
                {!isActive ? (
                    <div className="mb-5 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700">
                        <p className="font-semibold">This invoice is {invoice.status}.</p>
                        <p className="mt-0.5 text-xs">
                            It is read-only and cannot be paid or edited. It may be deleted from the
                            action buttons above.
                        </p>
                    </div>
                ) : null}
                <InvoiceAdminOverview invoice={invoice}>
                    {showPaymentActivity ? (
                        <section className="border-t border-slate-200  p-5">
                            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-bold text-slate-950">
                                        Payment History
                                    </h2>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Receipts, refunds, and cancellations for this invoice.
                                    </p>
                                </div>
                                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                    {payments.length}{" "}
                                    {payments.length === 1 ? "transaction" : "transactions"}
                                </span>
                            </div>
                            <InvoicePaymentActivity
                                invoice={invoice}
                                showInvoiceLink={false}
                                onChanged={loadInvoice}
                            />
                        </section>
                    ) : null}
                </InvoiceAdminOverview>
                {can("expenses") ? <InvoiceRelatedExpenses key={invoice.id} invoiceId={invoice.id} /> : null}
            </div>

            <div className="hidden" aria-hidden="true">
                <InvoicePrint invoice={invoice} />
            </div>

            <CollectPaymentModal
                open={collectOpen}
                title="Collect Invoice Payment"
                context={{
                    total: invoice.total,
                    paid_amount: invoice.paid_amount,
                    due_amount: invoice.due_amount,
                    currency: invoice.currency,
                    currency_snapshot: invoice.currency_snapshot,
                    document_values: invoice.document_values,
                }}
                saving={collecting}
                errors={collectErrors}
                onClose={() => setCollectOpen(false)}
                onSubmit={collectPayment}
            />

            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
