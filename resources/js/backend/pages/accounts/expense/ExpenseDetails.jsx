import { ArrowLeft, Ban, CheckCircle2, CreditCard, Download, FileText, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { expenseService } from "@backend/services/expenseService";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import ExpenseBillingSection from "./components/ExpenseBillingSection";
import ExpensePaymentHistory from "./components/ExpensePaymentHistory";
import ExpensePaymentModal from "./components/ExpensePaymentModal";

function formatDate(value) {
    return value
        ? adminFormatDate(value)
        : "-";
}

function titleCase(value) {
    return String(value || "-")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SummaryRow({ label, value, strong = false }) {
    return (
        <div className="flex justify-between gap-4">
            <span className="text-slate-500">{label}</span>
            <span className={strong ? "font-bold text-slate-900" : "font-medium text-slate-800"}>{value}</span>
        </div>
    );
}

function ExpenseOverview({ expense }) {
    return (
        <section className="rounded-lg border bg-white p-6 shadow-sm">
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
                <div>
                    <p className="text-xs uppercase text-slate-400">Expense Date</p>
                    <p className="mt-1 font-semibold">{formatDate(expense.expense_date)}</p>
                </div>
                <div>
                    <p className="text-xs uppercase text-slate-400">Expense For</p>
                    <p className="mt-1 font-semibold">{titleCase(expense.module_key || "general")}</p>
                </div>
                <div>
                    <p className="text-xs uppercase text-slate-400">Related Record</p>
                    <p className="mt-1 font-semibold">{expense.source_reference || "-"}</p>
                </div>
                <div>
                    <p className="text-xs uppercase text-slate-400">Status</p>
                    <p className="mt-1 font-semibold">{titleCase(expense.status)}</p>
                </div>
            </div>
        </section>
    );
}

function ExpenseItems({ items = [], currency }) {
    return (
        <section className="overflow-hidden rounded-lg border bg-white shadow-sm">
            <div className="border-b p-5">
                <h2 className="font-bold">Expense Items</h2>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Item</th>
                            <th className="px-4 py-3">Description</th>
                            <th className="px-4 py-3 text-right">Qty</th>
                            <th className="px-4 py-3 text-right">Rate</th>
                            <th className="px-4 py-3 text-right">Total</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {items.map((item) => (
                            <tr key={item.id}>
                                <td className="px-4 py-4 font-semibold">
                                    {item.item_name}
                                    {item.category_name?.trim().toLowerCase() !== item.item_name?.trim().toLowerCase() ? (
                                        <p className="text-xs font-normal text-slate-400">{item.category_name || "-"}</p>
                                    ) : null}
                                </td>
                                <td className="px-4 py-4 text-slate-600">{item.description || "-"}</td>
                                <td className="px-4 py-4 text-right">{item.quantity}</td>
                                <td className="px-4 py-4 text-right">{money(item.unit_price, currency)}</td>
                                <td className="px-4 py-4 text-right font-semibold">{money(item.total_amount, currency)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

function ExpenseAttachments({ attachments = [] }) {
    if (!attachments.length) return null;

    return (
        <section className="rounded-lg border bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-bold">Expense Documents</h2>
            <div className="grid gap-2 sm:grid-cols-2">
                {attachments.map((file) => (
                    <a
                        key={file.id}
                        href={file.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-lg border p-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        <span className="flex min-w-0 items-center gap-2">
                            <FileText size={16} className="shrink-0" />
                            <span className="truncate">{file.name}</span>
                        </span>
                        <Download size={15} className="shrink-0" />
                    </a>
                ))}
            </div>
        </section>
    );
}

function FinancialSummary({ expense, currency }) {
    return (
        <section className="rounded-lg border bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-bold">Financial Summary</h2>
            <div className="space-y-3 text-sm">
                <SummaryRow label="Subtotal" value={money(expense.subtotal, currency)} />
                {Number(expense.tax_amount) ? <SummaryRow label="Tax" value={`+${money(expense.tax_amount, currency)}`} /> : null}
                <div className="border-t pt-3">
                    <SummaryRow label="Expense Total" value={money(expense.total_amount, currency)} strong />
                </div>
                <SummaryRow
                    label="Paid Amount"
                    value={<span className="text-emerald-600">{money(expense.paid_amount, currency)}</span>}
                />
                <div className="border-t pt-3 text-lg">
                    <SummaryRow
                        label="Due Amount"
                        value={<span className="text-rose-600">{money(expense.due_amount, currency)}</span>}
                        strong
                    />
                </div>
                <SummaryRow label="Payment Status" value={titleCase(expense.payment_status)} />
            </div>
        </section>
    );
}

function SupplierInformation({ expense }) {
    return (
        <section className="rounded-lg border bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-bold">Supplier Information</h2>
            <div className="space-y-3 text-sm">
                <SummaryRow label="Supplier" value={expense.supplier_name || "-"} />
                <SummaryRow label="Paid To" value={expense.paid_to || "-"} />
                <SummaryRow label="Supplier Bill / Reference No." value={expense.reference_no || "-"} />
                <SummaryRow label="Created By" value={expense.creator || "-"} />
                <SummaryRow label="Approved By" value={expense.approver || "-"} />
            </div>
        </section>
    );
}

export default function ExpenseDetails() {
    const { id } = useParams();
    const can = useCan();
    const canEditExpense = can("expenses-edit");
    const canDeleteExpense = can("expenses-delete");
    const canCancelExpense = can("expenses-cancel");
    const canPayExpense = can("expenses-pay");
    const canApproveExpense = can("expenses-approve");
    const navigate = useNavigate();
    const [expense, setExpense] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [payOpen, setPayOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [payErrors, setPayErrors] = useState({});
    const confirm = useConfirmAlertModalHook();

    const load = useCallback(async (options = {}) => {
        const signal = options?.signal;
        setLoading(true);
        setError("");

        try {
            const data = await expenseService.show(id, { signal });
            if (!signal?.aborted) setExpense(data);
        } catch (requestError) {
            if (!signal?.aborted && requestError.code !== "ERR_CANCELED") {
                setError(requestError.response?.data?.message || "Unable to load expense.");
            }
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        const controller = new AbortController();
        load({ signal: controller.signal });
        return () => controller.abort();
    }, [load]);

    const recordPayment = async (payload) => {
        setSaving(true);
        setPayErrors({});

        try {
            await expenseService.pay(expense.id, payload);
            toastNotify.success("Expense payment recorded successfully.");
            setPayOpen(false);
            await load();
        } catch (paymentError) {
            const validationErrors = paymentError.response?.data?.errors || {};
            setPayErrors(Object.fromEntries(
                Object.entries(validationErrors).map(([key, messages]) => [
                    key,
                    Array.isArray(messages) ? messages[0] : messages,
                ]),
            ));
            toastNotify.error(paymentError.response?.data?.message || "Unable to record payment.");
        } finally {
            setSaving(false);
        }
    };

    const approveExpense = async () => {
        const confirmed = await confirm.configAlertModal({
            title: "Approve Expense",
            message: `Approve ${expense.expense_no}?`,
            type: "warning",
            confirmText: "Approve",
        });

        if (!confirmed) return;

        try {
            await expenseService.approve(expense.id);
            toastNotify.success("Expense approved successfully.");
            await load();
        } catch (approveError) {
            toastNotify.error(approveError.response?.data?.message || "Unable to approve expense.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const cancelExpense = async () => {
        const confirmed = await confirm.configAlertModal({
            title: "Cancel Expense",
            message: `Cancel ${expense.expense_no}? All active payments on this expense will also be cancelled. It will remain available for audit history.`,
            type: "danger",
            confirmText: "Cancel Expense",
            cancelText: "Keep Expense",
        });

        if (!confirmed) return;

        try {
            await expenseService.cancel(expense.id);
            toastNotify.success("Expense cancelled successfully.");
            await load();
        } catch (cancelError) {
            toastNotify.error(cancelError.response?.data?.message || "Unable to cancel expense.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const deleteExpense = async () => {
        const confirmed = await confirm.configAlertModal({
            title: "Delete Expense",
            message: `Delete expense "${expense.expense_no}"? This cannot be undone.`,
            type: "danger",
            confirmText: "Delete Expense",
            cancelText: "Keep Expense",
        });

        if (!confirmed) return;

        try {
            await expenseService.remove(expense.id);
            toastNotify.success("Expense deleted successfully.");
            navigate(ROUTES.expense.list, { replace: true });
        } catch (deleteError) {
            toastNotify.error(deleteError.response?.data?.message || "Unable to delete expense.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    if (loading) {
        return <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">Loading expense...</div>;
    }

    if (error || !expense) {
        return (
            <div className="min-h-screen bg-slate-50 p-6">
                <button type="button" onClick={() => navigate(ROUTES.expense.list)} className="mb-4 inline-flex items-center gap-2">
                    <ArrowLeft size={16} /> Back
                </button>
                <div className="rounded-lg bg-rose-50 p-4 text-rose-700">{error || "Expense not found."}</div>
            </div>
        );
    }

    const currency = expense.currency;
    const payments = expense.payments || [];
    const isClosed = ["cancelled", "void"].includes(expense.status);
    const isCancellable = !isClosed && payments.length > 0 && !expense.billed_invoice;
    const isDeletable = (payments.length === 0 || isClosed) && !expense.billed_invoice;

    return (
        <div className="min-h-screen">
            <div className="mx-auto">
                <header className="mb-6 flex flex-col justify-between gap-4 lg:flex-row">
                    <div className="flex gap-3">
                        <button type="button" title="Back to expenses" onClick={() => navigate(ROUTES.expense.list)} className="h-10 rounded-lg border bg-white p-2">
                            <ArrowLeft size={18} />
                        </button>
                        <div>
                            <h1 className="text-2xl font-bold text-slate-900">{expense.expense_no}</h1>
                            <p className="text-sm text-slate-500">{expense.supplier_name || expense.paid_to || "Expense voucher"}</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {canEditExpense && !isClosed ? (
                            <button type="button" title="Edit expense" onClick={() => navigate(ROUTES.expense.edit(expense.id))} className="inline-flex items-center gap-2 h-10 rounded-lg border bg-white px-4 py-2 text-sm font-semibold">
                                <Pencil size={16} /> Edit
                            </button>
                        ) : null}
                        {canCancelExpense && isCancellable ? (
                            <button type="button" title="Cancel expense" onClick={cancelExpense} className="inline-flex items-center gap-2 h-10 rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700">
                                <Ban size={16} /> Cancel Expense
                            </button>
                        ) : null}
                        {canDeleteExpense && isDeletable ? (
                            <button type="button" title="Delete expense" onClick={deleteExpense} className="inline-flex items-center gap-2 h-10 rounded-lg border border-rose-200 bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
                                <Trash2 size={16} /> Delete
                            </button>
                        ) : null}
                        {canApproveExpense && expense.status === "draft" && payments.length === 0 ? (
                            <Button type="button" title="Approve expense" onClick={approveExpense} className="h-10 rounded-lg px-4 font-semibold">
                                <CheckCircle2 size={16} /> Approve
                            </Button>
                        ) : null}
                        {canPayExpense && expense.status === "approved" && Number(expense.due_amount) > 0 ? (
                            <Button type="button" title="Add expense payment" onClick={() => setPayOpen(true)} className="h-10 rounded-lg px-4 font-semibold">
                                <CreditCard size={16} /> Pay Expense
                            </Button>
                        ) : null}
                    </div>
                </header>

                {isClosed ? (
                    <div className="mb-5 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700">
                        <p className="font-semibold">This expense is {expense.status}.</p>
                        <p className="mt-0.5 text-xs">It is read-only and cannot be paid or edited. It may be deleted from the action buttons above.</p>
                    </div>
                ) : null}

                <div className="grid gap-5 lg:grid-cols-12">
                    <main className="space-y-5 lg:col-span-8">
                        <ExpenseOverview expense={expense} />
                        <ExpenseItems items={expense.items || []} currency={currency} />
                        {expense.payments?.length ? (
                            <ExpensePaymentHistory
                                payments={expense.payments}
                                currency={currency}
                                onChanged={load}
                            />
                        ) : null}
                        <ExpenseAttachments attachments={expense.attachments || []} />
                    </main>

                    <aside className="space-y-5 lg:col-span-4">
                        <ExpenseBillingSection expense={expense} />
                        <FinancialSummary expense={expense} currency={currency} />
                        <SupplierInformation expense={expense} />
                        {expense.internal_note ? (
                            <section className="rounded-lg border bg-amber-50 p-5">
                                <h2 className="mb-2 font-bold">Internal Note</h2>
                                <p className="whitespace-pre-wrap text-sm text-slate-700">{expense.internal_note}</p>
                            </section>
                        ) : null}
                    </aside>
                </div>

                <ExpensePaymentModal
                    open={payOpen}
                    expense={expense}
                    saving={saving}
                    errors={payErrors}
                    onClose={() => setPayOpen(false)}
                    onSubmit={recordPayment}
                />

                <ConfirmAlertModal
                    alertModalContent={confirm.alertModalContent}
                    handleAlertConfirm={confirm.handleAlertConfirm}
                    handleAlertClose={confirm.handleAlertClose}
                />
            </div>
        </div>
    );
}
