import { FileText, Paperclip } from "lucide-react";

import InvoiceProfitSummary from "@backend/components/finance/InvoiceProfitSummary";
import RelatedRecord from "@backend/components/input/RelatedRecord";
import RichTextContent from "@backend/components/text-editor/RichTextContent";
import { ROUTES } from "@backend/lib/routes";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as formatMoney, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";

function titleCase(value) {
    return String(value || "-")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusBadge({ value }) {
    const color = {
        paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
        partial: "border-amber-200 bg-amber-50 text-amber-700",
        overdue: "border-rose-200 bg-rose-50 text-rose-700",
        unpaid: "border-slate-200 bg-slate-100 text-slate-700",
        draft: "border-slate-200 bg-slate-100 text-slate-700",
        cancelled: "border-rose-200 bg-rose-50 text-rose-700",
        void: "border-rose-200 bg-rose-50 text-rose-700",
    }[value] || "border-slate-200 bg-slate-100 text-slate-700";

    return <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${color}`}>{titleCase(value)}</span>;
}

function MetaItem({ label, value, children }) {
    return (
        <div className="min-w-0 px-5 py-2">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
            <dd title={!children && value ? String(value) : undefined} className="mt-1 truncate text-sm font-semibold text-slate-800">
                {children || value || "-"}
            </dd>
        </div>
    );
}

function TotalRow({ label, value, strong = false, valueClass = "text-slate-800" }) {
    return (
        <div className={`flex items-baseline justify-between gap-5 py-2 ${strong ? "border-t border-slate-200 text-base font-bold" : "text-sm"}`}>
            <span className={strong ? "text-slate-950" : "text-slate-500"}>{label}</span>
            <span className={`tabular-nums ${strong ? "font-bold" : "font-semibold"} ${valueClass}`}>{value}</span>
        </div>
    );
}

function NoteBlock({ title, value, adminOnly = false, rich = false }) {
    return (
        <div className="rounded-lg bg-slate-50 p-4">
            <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h3>
                {adminOnly ? <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Admin only</span> : null}
            </div>
            {rich
                ? <RichTextContent value={value} className="mt-2 text-sm leading-6 text-slate-600 !overflow-x-visible [overflow-wrap:anywhere] [&_table]:!w-full [&_pre]:!whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]" />
                : <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{value}</p>}
        </div>
    );
}

export default function InvoiceAdminOverview({ invoice, children }) {
    const currency = invoice.currency || getDefaultCurrencyCode();
    const displayStatus = ["draft", "cancelled", "void"].includes(invoice.status)
        ? invoice.status
        : invoice.payment_status;
    const customerRecord = invoice.customer_id
        ? {
            value: String(invoice.customer_id),
            label: invoice.billing_name || `Customer #${invoice.customer_id}`,
            url: ROUTES.customers.profile(invoice.customer_id),
        }
        : null;
    const attachments = invoice.attachments || [];
    const internalNote = invoice.internal_note || invoice.note;
    const hasSupplementaryContent = internalNote || invoice.customer_note || invoice.terms || attachments.length;
    const appliedPayments = (invoice.payments || [])
        .filter((payment) => payment.status === "completed" && payment.direction !== "debit" && payment.type !== "refund");
    const appliedPaymentMethods = [...new Set(
        appliedPayments
            .map((payment) => payment.method)
            .filter(Boolean)
    )];
    const paymentMethodLabel = appliedPaymentMethods.length > 1
        ? "Multiple Methods"
        : (appliedPaymentMethods[0] ? formatPaymentMethod(appliedPaymentMethods[0]) : "Not paid");
    const paymentDetailsLabel = appliedPayments.length === 0
        ? "Not paid"
        : appliedPayments.length > 1
            ? "See payment history"
            : [appliedPayments[0]?.method_info, appliedPayments[0]?.reference_no]
                .filter(Boolean)
                .join(" • ") || "Not provided";

    return (
        <div className="space-y-6">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-stretch">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Billed to</p>
                            <StatusBadge value={displayStatus} />
                        </div>
                        <div className="mt-3">
                            <RelatedRecord
                                record={customerRecord}
                                emptyText={invoice.billing_name || "No linked customer"}
                                showDescription={false}
                                className="text-lg"
                            />
                        </div>
                        {(invoice.display_billing_address || invoice.billing_address) ? (
                            <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-6 text-slate-600">
                                {invoice.display_billing_address || invoice.billing_address}
                            </p>
                        ) : null}
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-500">
                            {invoice.billing_phone ? <span>{invoice.billing_phone}</span> : null}
                            {invoice.billing_email ? <span className="break-all">{invoice.billing_email}</span> : null}
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                        <dl
                            className="grid divide-slate-200 border-slate-200 bg-slate-50"
                            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}
                        >
                            <MetaItem label="Invoice Date" value={formatDate(invoice.issue_date)} />
                            <MetaItem label="Due Date" value={formatDate(invoice.due_date)} />
                            <MetaItem label="Payment Method" value={paymentMethodLabel} />
                            <MetaItem label="Payment Details" value={paymentDetailsLabel} />
                            { invoice.reference_no && <MetaItem label="Reference" value={invoice.reference_no} /> }
                            <MetaItem label="Module" value={titleCase(invoice.module_key || "general")} />
                            <MetaItem label="Created By" value={invoice.issued_by || invoice.created_by} />
                        </dl>
                    </div>
                </div>

                <div className="grid border-t border-slate-200 xl:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="min-w-0">
                        <div className="border-b border-slate-200 px-6 py-4">
                            <h2 className="text-base font-bold text-slate-950">Invoice Items</h2>
                            <p className="mt-1 text-sm text-slate-500">Services and charges included in this invoice.</p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] text-left text-sm">
                                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                                    <tr>
                                        <th className="px-6 py-3 font-semibold">Item</th>
                                        <th className="px-4 py-3 text-right font-semibold">Quantity</th>
                                        <th className="px-4 py-3 text-right font-semibold">Unit Price</th>
                                        <th className="px-4 py-3 text-right font-semibold">Discount</th>
                                        <th className="px-6 py-3 text-right font-semibold">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(invoice.items || []).map((item, index) => (
                                        <tr key={item.id || `${item.title}-${index}`}>
                                            <td className="px-6 py-4">
                                                <p className="font-semibold text-slate-900">{item.title || "-"}</p>
                                                {item.description ? <p className="mt-1 text-xs leading-5 text-slate-500">{item.description}</p> : null}
                                            </td>
                                            <td className="px-4 py-4 text-right tabular-nums text-slate-600">{Number(item.quantity || 0).toLocaleString()}</td>
                                            <td className="px-4 py-4 text-right tabular-nums text-slate-600">{formatMoney(item.unit_price, currency)}</td>
                                            <td className="px-4 py-4 text-right tabular-nums text-slate-600">{formatMoney(item.discount, currency)}</td>
                                            <td className="px-6 py-4 text-right font-semibold tabular-nums text-slate-900">{formatMoney(item.total, currency)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <aside className="border-t border-slate-200 bg-slate-50 p-6 xl:border-l xl:border-t-0">
                        <h2 className="mb-2 text-sm font-bold text-slate-950">Amount Summary</h2>
                        <TotalRow label="Subtotal" value={formatMoney(invoice.subtotal, currency)} />
                        {Number(invoice.discount || 0) !== 0 ? <TotalRow label="Discount" value={`- ${formatMoney(invoice.discount, currency)}`} /> : null}
                        {Number(invoice.tax || 0) !== 0 ? <TotalRow label="Tax" value={`+ ${formatMoney(invoice.tax, currency)}`} /> : null}
                        {Number(invoice.service_fee || 0) !== 0 ? <TotalRow label="Service Fee" value={`+ ${formatMoney(invoice.service_fee, currency)}`} /> : null}
                        {Number(invoice.additional_charge || 0) !== 0 ? <TotalRow label="Additional Charge" value={`+ ${formatMoney(invoice.additional_charge, currency)}`} /> : null}
                        {Number(invoice.round_off || 0) !== 0 ? <TotalRow label="Round Off" value={formatMoney(invoice.round_off, currency)} /> : null}
                        <TotalRow label="Grand Total" value={formatMoney(invoice.total, currency)} strong />
                        <TotalRow label="Amount Paid" value={`- ${formatMoney(invoice.paid_amount, currency)}`} valueClass="text-emerald-700" />
                        <TotalRow label="Balance Due" value={formatMoney(invoice.due_amount, currency)} strong valueClass={Number(invoice.due_amount || 0) > 0 ? "text-rose-700" : "text-slate-950"} />
                        <InvoiceProfitSummary summary={invoice.expense_summary} />
                    </aside>
                </div>
                
                {children}

                {hasSupplementaryContent ? (
                    <div className="grid gap-4 border-t border-slate-200 p-6 lg:grid-cols-2">
                        {invoice.terms ? <div className="min-w-0 lg:col-span-2"><NoteBlock title="Terms & Conditions" value={invoice.terms} rich /></div> : null}
                        {internalNote ? <div className="lg:col-span-2"><NoteBlock title="Internal Note" value={internalNote} adminOnly /></div> : null}
                        {invoice.customer_note ? <NoteBlock title="Customer Note" value={invoice.customer_note} /> : null}
                        {attachments.length ? (
                            <div className="rounded-lg bg-slate-50 p-4">
                                <div className="flex items-center gap-2">
                                    <Paperclip size={15} className="text-slate-400" />
                                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Attachments</h3>
                                </div>
                                <div className="mt-3 grid gap-2">
                                    {attachments.map((attachment) => (
                                        <a
                                            key={attachment.id}
                                            href={attachment.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            title={`Open ${attachment.file_name}`}
                                            className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
                                        >
                                            <FileText size={16} className="shrink-0 text-slate-400" />
                                            <span className="truncate">{attachment.file_name}</span>
                                        </a>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </section>
        </div>
    );
}
