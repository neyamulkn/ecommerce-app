import {
    ArrowLeft,
    Building2,
    CreditCard,
    Download,
    Edit3,
    Eye,
    Mail,
    MapPin,
    MoreVertical,
    Phone,
    Printer,
    ReceiptText,
    RotateCcw,
    Wallet,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableViewButton } from "@backend/components/ui/buttons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import PaymentDetailsModal from "@backend/pages/accounts/components/PaymentDetailsModal";
import VoidPaymentModal from "@backend/pages/accounts/components/VoidPaymentModal";
import ExpensePaymentModal from "@backend/pages/accounts/expense/components/ExpensePaymentModal";
import { expenseService } from "@backend/services/expenseService";
import { paymentTransactionService } from "@backend/services/paymentTransactionService";
import { supplierService } from "@backend/services/supplierService";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money } from "@backend/utils/currencyFormat";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";
import { toastNotify } from "@backend/utils/toast";

import SupplierFormModal from "./SupplierFormModal";
import { supplierTypeSelectOptions, useSupplierTypes } from "./supplierTypeOptions";

const PER_PAGE = 10;

function titleCase(value) {
    return String(value || "-").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusBadge({ value }) {
    const style = {
        active: "bg-emerald-50 text-emerald-700",
        approved: "bg-blue-50 text-blue-700",
        paid: "bg-emerald-50 text-emerald-700",
        partially_paid: "bg-amber-50 text-amber-700",
        unpaid: "bg-rose-50 text-rose-700",
        completed: "bg-emerald-50 text-emerald-700",
        cancelled: "bg-red-50 text-red-700",
        draft: "bg-slate-100 text-slate-600",
    }[value] || "bg-slate-100 text-slate-600";

    return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{titleCase(value)}</span>;
}

function DetailRow({ label, value, multiline = false }) {
    return (
        <div className={multiline ? "sm:col-span-2" : ""}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className={`mt-1 text-sm font-medium text-slate-800 ${multiline ? "whitespace-pre-line" : ""}`}>{value || "-"}</p>
        </div>
    );
}

function BalanceCard({ balance, defaultCurrency }) {
    return (
        <div className={`rounded-lg border bg-white p-4 shadow-sm ${balance.currency === defaultCurrency ? "border-cPrimary200 ring-1 ring-cPrimary100" : "border-slate-200"}`}>
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{balance.currency} Balance</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{money(balance.due_amount, balance.currency)}</p>
                </div>
                <span className="rounded-lg bg-rose-50 p-2.5 text-rose-600"><Wallet size={19} /></span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                <div><p className="text-slate-400">Total Expenses</p><p className="mt-0.5 font-semibold text-slate-700">{money(balance.total_amount, balance.currency)}</p></div>
                <div><p className="text-slate-400">Total Paid</p><p className="mt-0.5 font-semibold text-emerald-600">{money(balance.paid_amount, balance.currency)}</p></div>
                <div><p className="text-slate-400">Overdue</p><p className="mt-0.5 font-semibold text-rose-600">{money(balance.overdue_amount, balance.currency)}</p></div>
                <div><p className="text-slate-400">Approved Expenses</p><p className="mt-0.5 font-semibold text-slate-700">{balance.expense_count}</p></div>
            </div>
        </div>
    );
}

export default function SupplierDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const can = useCan();
    const activeRequest = useRef(null);
    const loadedPages = useRef({ supplierId: null, expensePage: null, paymentPage: null });
    const [supplier, setSupplier] = useState(null);
    const [balances, setBalances] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [payments, setPayments] = useState([]);
    const [expenseMeta, setExpenseMeta] = useState({});
    const [paymentMeta, setPaymentMeta] = useState({});
    const [expensePage, setExpensePage] = useState(1);
    const [paymentPage, setPaymentPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(false);
    const [savingSupplier, setSavingSupplier] = useState(false);
    const [supplierErrors, setSupplierErrors] = useState({});
    const [payingExpense, setPayingExpense] = useState(null);
    const [savingPayment, setSavingPayment] = useState(false);
    const [paymentErrors, setPaymentErrors] = useState({});
    const [detailsPayment, setDetailsPayment] = useState(null);
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelling, setCancelling] = useState(false);
    const { types } = useSupplierTypes();
    const typeNames = Object.fromEntries(supplierTypeSelectOptions(types).map((type) => [type.value, type.label]));

    const load = useCallback(async (section = "all", nextExpensePage = expensePage, nextPaymentPage = paymentPage) => {
        activeRequest.current?.abort();
        const controller = new AbortController();
        activeRequest.current = controller;
        setLoading(true);
        try {
            const response = await supplierService.show(id, {
                section,
                expense_page: nextExpensePage,
                payment_page: nextPaymentPage,
                per_page: PER_PAGE,
            }, { signal: controller.signal });
            if (response.supplier) setSupplier(response.supplier);
            if (response.balances) setBalances(response.balances);
            if (response.expenses) setExpenses(response.expenses);
            if (response.payments) setPayments(response.payments);
            if (response.expense_meta) setExpenseMeta(response.expense_meta);
            if (response.payment_meta) setPaymentMeta(response.payment_meta);
        } catch (error) {
            if (error.code === "ERR_CANCELED") return;
            toastNotify.error(error.response?.data?.message || "Unable to load supplier details.");
            if (error.response?.status === 404) navigate(ROUTES.supplier.list, { replace: true });
        } finally {
            if (activeRequest.current === controller) setLoading(false);
        }
    }, [expensePage, id, navigate, paymentPage]);

    useEffect(() => {
        const previous = loadedPages.current;
        const supplierChanged = previous.supplierId !== id;
        const expenseChanged = previous.expensePage !== expensePage;
        const paymentChanged = previous.paymentPage !== paymentPage;
        const section = supplierChanged || (expenseChanged && paymentChanged)
            ? "all"
            : (expenseChanged ? "expenses" : "payments");

        loadedPages.current = { supplierId: id, expensePage, paymentPage };
        load(section, expensePage, paymentPage);
    }, [expensePage, id, load, paymentPage]);

    useEffect(() => () => {
        activeRequest.current?.abort();
        activeRequest.current = null;
    }, []);

    const saveSupplier = async (payload) => {
        setSavingSupplier(true);
        setSupplierErrors({});
        try {
            await supplierService.update(supplier.id, payload);
            toastNotify.success("Supplier updated successfully.");
            setEditing(false);
            await load();
        } catch (error) {
            setSupplierErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, messages]) => [
                key,
                Array.isArray(messages) ? messages[0] : messages,
            ])));
            toastNotify.error(error.response?.data?.message || "Unable to update supplier.");
        } finally {
            setSavingSupplier(false);
        }
    };

    const recordPayment = async (payload) => {
        setSavingPayment(true);
        setPaymentErrors({});
        try {
            await expenseService.pay(payingExpense.id, payload);
            toastNotify.success("Supplier payment recorded successfully.");
            setPayingExpense(null);
            await load();
        } catch (error) {
            setPaymentErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, messages]) => [
                key,
                Array.isArray(messages) ? messages[0] : messages,
            ])));
            toastNotify.error(error.response?.data?.message || "Unable to record supplier payment.");
        } finally {
            setSavingPayment(false);
        }
    };

    const confirmCancellation = async (reason) => {
        setCancelling(true);
        try {
            await paymentTransactionService.void(cancelTarget.id, reason);
            toastNotify.success("Payment cancelled successfully.");
            setCancelTarget(null);
            setDetailsPayment(null);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to cancel the payment.");
        } finally {
            setCancelling(false);
        }
    };

    const printReceipt = (payment) => paymentTransactionService.printReceipt(payment.id)
        .catch(() => toastNotify.error("Unable to open the payment receipt."));

    const downloadReceipt = (payment) => paymentTransactionService.downloadReceipt(payment.id, payment.payment_no)
        .catch(() => toastNotify.error("Unable to download the payment receipt."));

    if (loading && !supplier) {
        return <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">Loading supplier details...</div>;
    }

    if (!supplier) return null;

    return (
        <div className="min-h-screen">
            <button type="button" title="Back to suppliers" onClick={() => navigate(ROUTES.supplier.list)} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
                <ArrowLeft size={16} /> Back to Suppliers
            </button>

            <header className="mb-6 flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm lg:flex-row">
                <div className="flex gap-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cPrimary50 text-cPrimary600"><Building2 size={24} /></span>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-bold text-slate-900">{supplier.name}</h1>
                            <StatusBadge value={supplier.status} />
                        </div>
                        <p className="mt-1 text-sm text-slate-500">{supplier.supplier_no} · {typeNames[supplier.type] || titleCase(supplier.type)} · Default currency {supplier.currency}</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    {can("supplier-payments") ? (
                        <Button type="button" variant="outline" title="Open supplier payments" onClick={() => navigate(ROUTES.supplier.payments)} className="h-10 rounded-lg">
                            <CreditCard size={16} /> All Payables
                        </Button>
                    ) : null}
                    {can("supplier.update") ? (
                        <Button type="button" title="Edit supplier" onClick={() => setEditing(true)} className="h-10 rounded-lg">
                            <Edit3 size={16} /> Edit Supplier
                        </Button>
                    ) : null}
                </div>
            </header>

            <section className="mb-6 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
                <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="font-bold text-slate-900">Supplier Information</h2>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <DetailRow label="Contact Person" value={supplier.contact_person} />
                        <DetailRow label="Tax / Registration No." value={supplier.tax_no} />
                        <DetailRow label="Phone" value={supplier.phone} />
                        <DetailRow label="Email" value={supplier.email} />
                        <DetailRow label="Payment Terms" value={supplier.payment_terms_days ? `${supplier.payment_terms_days} days` : "Due immediately"} />
                        <DetailRow label="Linked Expenses" value={supplier.expenses_count || 0} />
                        <DetailRow label="Address" value={supplier.address} multiline />
                        <DetailRow label="Bank / Payment Information" value={supplier.bank_details} multiline />
                        <DetailRow label="Internal Note" value={supplier.note} multiline />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
                        {supplier.phone ? <span className="inline-flex items-center gap-1.5"><Phone size={14} /> {supplier.phone}</span> : null}
                        {supplier.email ? <span className="inline-flex items-center gap-1.5"><Mail size={14} /> {supplier.email}</span> : null}
                        {supplier.address ? <span className="inline-flex items-center gap-1.5"><MapPin size={14} /> Address recorded</span> : null}
                    </div>
                </div>

                <div>
                    <div className="mb-3 flex items-center justify-between">
                        <div>
                            <h2 className="font-bold text-slate-900">Financial Summary</h2>
                            <p className="mt-1 text-xs text-slate-500">Approved expenses grouped by transaction currency.</p>
                        </div>
                    </div>
                    {balances.length ? (
                        <div className="grid gap-4 md:grid-cols-2">
                            {balances.map((balance) => <BalanceCard key={balance.currency} balance={balance} defaultCurrency={supplier.currency} />)}
                        </div>
                    ) : (
                        <div className="flex min-h-52 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white p-6 text-center">
                            <div><ReceiptText className="mx-auto text-slate-300" /><p className="mt-2 text-sm font-semibold text-slate-600">No approved expenses yet</p><p className="mt-1 text-xs text-slate-400">Balances will appear after an expense is approved.</p></div>
                        </div>
                    )}
                </div>
            </section>

            <section className="mb-6 rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 p-5">
                    <div><h2 className="font-bold text-slate-900">Supplier Expenses</h2><p className="mt-1 text-xs text-slate-500">All bills and operational expenses linked to this supplier.</p></div>
                    <span className="text-sm font-semibold text-slate-500">{expenseMeta.total || 0} records</span>
                </div>
                <DataTable
                    columns={[
                        { label: "Expense", width: "170px" },
                        { label: "Date", width: "120px" },
                        { label: "Due Date", width: "120px" },
                        { label: "Total", width: "130px" },
                        { label: "Paid", width: "130px" },
                        { label: "Balance", width: "130px" },
                        { label: "Status", width: "125px" },
                        { label: "Actions", width: "140px", className: "text-center" },
                    ]}
                    data={expenses}
                    loading={loading}
                    notFoundMessage="No expenses are linked to this supplier."
                    renderRow={(expense) => (
                        <DataTableRow key={expense.id}>
                            <DataTableCell><p className="font-semibold text-slate-900">{expense.expense_no}</p><p className="text-xs text-slate-400">{expense.reference_no || "No reference"}</p></DataTableCell>
                            <DataTableCell>{formatDate(expense.expense_date)}</DataTableCell>
                            <DataTableCell>{formatDate(expense.due_date)}</DataTableCell>
                            <DataTableCell className="font-semibold">{money(expense.total_amount, expense.currency)}</DataTableCell>
                            <DataTableCell className="text-emerald-600">{money(expense.paid_amount, expense.currency)}</DataTableCell>
                            <DataTableCell className="font-semibold text-rose-600">{money(expense.due_amount, expense.currency)}</DataTableCell>
                            <DataTableCell><StatusBadge value={expense.status === "approved" ? expense.payment_status : expense.status} /></DataTableCell>
                            <DataTableCell className="text-center">
                                <div className="flex justify-center gap-2">
                                    {can("expenses") ? <TableViewButton title="View expense" onClick={() => navigate(ROUTES.expense.details(expense.id))} /> : null}
                                    {can("expenses") && expense.status === "approved" && Number(expense.due_amount || 0) > 0 ? (
                                        <Button type="button" size="sm" title="Pay supplier expense" onClick={() => setPayingExpense(expense)} className="h-8 rounded-lg"><CreditCard size={14} /> Pay</Button>
                                    ) : null}
                                </div>
                            </DataTableCell>
                        </DataTableRow>
                    )}
                />
                <DataTablePagination meta={expenseMeta} page={expensePage} setPage={setExpensePage} loading={loading} perPage={PER_PAGE} className="border-t border-slate-100" />
            </section>

            <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 p-5">
                    <div><h2 className="font-bold text-slate-900">Payment History</h2><p className="mt-1 text-xs text-slate-500">Completed and cancelled payments across this supplier’s expenses.</p></div>
                    <span className="text-sm font-semibold text-slate-500">{paymentMeta.total || 0} records</span>
                </div>
                <DataTable
                    columns={[
                        { label: "Payment", width: "175px" },
                        { label: "Expense", width: "150px" },
                        { label: "Date", width: "120px" },
                        { label: "Method", width: "170px" },
                        { label: "Reference", width: "150px" },
                        { label: "Amount", width: "140px" },
                        { label: "Status", width: "110px" },
                        { label: "Actions", width: "90px", className: "text-center" },
                    ]}
                    data={payments}
                    loading={loading}
                    notFoundMessage="No payments have been recorded for this supplier."
                    renderRow={(payment) => (
                        <DataTableRow key={payment.id}>
                            <DataTableCell><p className="font-semibold text-slate-900">{payment.payment_no}</p><p className="text-xs text-slate-400">{payment.receiver || "System"}</p></DataTableCell>
                            <DataTableCell>{can("expenses") ? <button type="button" onClick={() => navigate(ROUTES.expense.details(payment.expense_id))} className="font-semibold text-cPrimary600 hover:underline">{payment.expense_no}</button> : payment.expense_no}</DataTableCell>
                            <DataTableCell>{formatDate(payment.paid_at || payment.created_at)}</DataTableCell>
                            <DataTableCell><p className="font-medium">{formatPaymentMethod(payment.method)}</p><p className="max-w-40 truncate text-xs text-slate-400">{payment.method_info || "-"}</p></DataTableCell>
                            <DataTableCell>{payment.reference_no || "-"}</DataTableCell>
                            <DataTableCell className="font-bold text-rose-600">{money(payment.amount, payment.currency)}</DataTableCell>
                            <DataTableCell><StatusBadge value={payment.status} /></DataTableCell>
                            <DataTableCell className="text-center">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild><button type="button" title="Payment actions" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><MoreVertical size={16} /></button></DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="min-w-52">
                                        <DropdownMenuItem onClick={() => setDetailsPayment(payment)} className="flex items-center gap-2"><Eye size={14} /> View Details</DropdownMenuItem>
                                        {can("transactions") ? (
                                            <>
                                                <DropdownMenuItem onClick={() => printReceipt(payment)} className="flex items-center gap-2"><Printer size={14} /> Print Receipt</DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => downloadReceipt(payment)} className="flex items-center gap-2"><Download size={14} /> Download Receipt PDF</DropdownMenuItem>
                                            </>
                                        ) : null}
                                        {can("transactions-void") && payment.voidable ? (
                                            <DropdownMenuItem variant="destructive" onClick={() => setCancelTarget(payment)} className="flex items-center gap-2"><RotateCcw size={14} /> Cancel Payment</DropdownMenuItem>
                                        ) : null}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </DataTableCell>
                        </DataTableRow>
                    )}
                />
                <DataTablePagination meta={paymentMeta} page={paymentPage} setPage={setPaymentPage} loading={loading} perPage={PER_PAGE} className="border-t border-slate-100" />
            </section>

            <SupplierFormModal open={editing} supplier={supplier} saving={savingSupplier} errors={supplierErrors} onClose={() => setEditing(false)} onSubmit={saveSupplier} />
            <ExpensePaymentModal open={Boolean(payingExpense)} expense={payingExpense} saving={savingPayment} errors={paymentErrors} onClose={() => setPayingExpense(null)} onSubmit={recordPayment} />
            <PaymentDetailsModal
                open={Boolean(detailsPayment)}
                payment={detailsPayment}
                canVoid={can("transactions-void")}
                showInvoiceLink={false}
                showSourceLink={false}
                showReceiptActions={can("transactions")}
                onClose={() => setDetailsPayment(null)}
                onPrint={() => printReceipt(detailsPayment)}
                onDownload={() => downloadReceipt(detailsPayment)}
                onVoid={() => setCancelTarget(detailsPayment)}
            />
            <VoidPaymentModal open={Boolean(cancelTarget)} payment={cancelTarget} saving={cancelling} onClose={() => setCancelTarget(null)} onConfirm={confirmCancellation} />
        </div>
    );
}
