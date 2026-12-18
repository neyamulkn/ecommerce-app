import { useMemo } from "react";

import RichTextContent from "@backend/components/text-editor/RichTextContent";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as formatMoney, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { customerDocument } from "@backend/utils/documentCurrency";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";

function statusClass(status) {
    return {
        paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
        partial: "border-amber-200 bg-amber-50 text-amber-700",
        overdue: "border-rose-200 bg-rose-50 text-rose-700",
        unpaid: "border-slate-200 bg-slate-100 text-slate-700",
        cancelled: "border-rose-200 bg-rose-50 text-rose-700",
        void: "border-rose-200 bg-rose-50 text-rose-700",
    }[status] || "border-slate-200 bg-slate-100 text-slate-700";
}

export default function InvoiceDocument({ invoice: record, showPaymentsApplied = false }) {
    const invoice = customerDocument(record);
    const siteName = useSiteSetting("site_settings.site_name", "Online Store");
    const legalName = useSiteSetting("site_settings.company_legal_name", "");
    const officeAddress = useSiteSetting("site_settings.office_address", "");
    const contactEmail = useSiteSetting("site_settings.contact_email", "");
    const phone = useSiteSetting("site_settings.phone", "");
    const registrationNo = useSiteSetting("site_settings.business_registration_number", "");
    const taxId = useSiteSetting("site_settings.tax_id", "");
    const invoiceLogo = useSiteSetting("branding_settings.invoice_logo", "");
    const adminLogo = useSiteSetting("branding_settings.admin_logo", "");
    const websiteLogo = useSiteSetting("branding_settings.main_logo", "");

    const companyName = legalName || siteName;
    const logo = invoiceLogo || websiteLogo || adminLogo;
    const currency = invoice.currency || getDefaultCurrencyCode();
    const billingAddress = invoice.display_billing_address || invoice.billing_address;
    const isVoided = ["cancelled", "void"].includes(invoice.status);
    const hasPartialPayment = Number(invoice.paid_amount || 0) > 0 && Number(invoice.due_amount || 0) > 0;

    const completedPayments = useMemo(
        () =>
            (invoice.payments || [])
                .filter((payment) => payment.status === "completed")
                .slice()
                .sort(
                    (left, right) =>
                        new Date(left.paid_at || left.created_at || 0) -
                        new Date(right.paid_at || right.created_at || 0)
                ),
        [invoice.payments]
    );

    return (
            <article className="relative rounded-xl border border-slate-200 bg-white p-6 text-slate-800 shadow-sm sm:p-8">
                {isVoided ? (
                    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden">
                        <span className="-rotate-12 border-4 border-rose-200 px-8 py-3 text-2xl opacity-50 font-black uppercase tracking-widest text-rose-200">
                            {invoice.status}
                        </span>
                    </div>
                ) : null}

                <header className="invoice-keep-together">
                    <div className="flex min-h-24 flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                        {logo ? (
                            <img
                                src={logo}
                                alt={`${companyName} logo`}
                                loading="eager"
                                decoding="sync"
                                className="block h-auto max-h-24 w-[270px] max-w-full object-contain object-left"
                            />
                        ) : (
                            <h2 className="text-xl font-black tracking-tight text-slate-950">{companyName}</h2>
                        )}
                        </div>

                        <div className="shrink-0 sm:text-right">
                            <p className="text-3xl font-black tracking-tight text-slate-950">INVOICE</p>
                            <p className="mt-1 text-base font-bold text-slate-900">#{invoice.invoice_no}</p>
                            {invoice.reference_no ? <p className="mt-1 text-xs text-slate-500">Customer Ref / PO: {invoice.reference_no}</p> : null}
                            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Issued {formatDate(invoice.issue_date)}</p>

                        </div>
                    </div>

                    <div className="mt-7 grid gap-8 border-t border-slate-200 pt-6 sm:grid-cols-2">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Bill To</p>
                            <h3 className="mt-2 text-base font-bold text-slate-950">{invoice.billing_name || "-"}</h3>
                            {billingAddress ? <p className="mt-1 max-w-sm whitespace-pre-line text-sm leading-5 text-slate-600">{billingAddress}</p> : null}
                            {invoice.billing_phone ? <p className="mt-1 text-sm text-slate-600">Phone: {invoice.billing_phone}</p> : null}
                            {invoice.billing_email ? <p className="text-sm text-slate-600">Email: {invoice.billing_email}</p> : null}
                        </div>

                        <div className="sm:ml-auto sm:w-full sm:max-w-sm">
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Bill From</p>
                            <h3 className="mt-2 text-base font-bold text-slate-950">{companyName}</h3>
                            {officeAddress ? <p className="mt-1 whitespace-pre-line text-sm leading-5 text-slate-600">{officeAddress}</p> : null}
                            {phone ? <p className="mt-1 text-sm text-slate-600">Phone: {phone}</p> : null}
                            {contactEmail ? <p className="text-sm text-slate-600">Email: {contactEmail}</p> : null}
                            {registrationNo ? <p className="mt-1 text-xs text-slate-500">Registration No: {registrationNo}</p> : null}
                            {taxId ? <p className="text-xs text-slate-500">Tax / VAT ID: {taxId}</p> : null}
                        </div>
                    </div>

                </header>

                <section className="mt-6 overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                            <tr>
                                <th className="px-4 py-3">Description</th>
                                <th className="px-4 py-3 text-right">Qty</th>
                                <th className="px-4 py-3 text-right">Rate</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {(invoice.items || []).map((item, index) => (
                                <tr key={item.id || `${item.title}-${index}`}>
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-slate-900">{item.title || "-"}</p>
                                        {item.description ? <p className="mt-0.5 text-xs leading-5 text-slate-500">{item.description}</p> : null}
                                    </td>
                                    <td className="px-4 py-3 text-right text-slate-600">{Number(item.quantity || 0).toLocaleString()}</td>
                                    <td className="px-4 py-3 text-right text-slate-600">{formatMoney(item.unit_price, currency)}</td>
                                    <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatMoney(item.total, currency)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>

                <section className="invoice-keep-together mt-6 flex justify-end">
                    <div className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <div className="p-5">
                            <TotalRow label="Subtotal" value={formatMoney(invoice.subtotal, currency)} />
                            {Number(invoice.discount || 0) !== 0 ? <TotalRow label="Discount" value={`- ${formatMoney(invoice.discount, currency)}`} /> : null}
                            {Number(invoice.tax || 0) !== 0 ? <TotalRow label="Tax" value={`+ ${formatMoney(invoice.tax, currency)}`} /> : null}
                            {Number(invoice.service_fee || 0) !== 0 ? <TotalRow label="Service Fee" value={`+ ${formatMoney(invoice.service_fee, currency)}`} /> : null}
                            {Number(invoice.additional_charge || 0) !== 0 ? <TotalRow label="Additional Charge" value={`+ ${formatMoney(invoice.additional_charge, currency)}`} /> : null}
                            {Number(invoice.round_off || 0) !== 0 ? <TotalRow label="Round Off" value={formatMoney(invoice.round_off, currency)} /> : null}

                            <div className="mt-3 flex items-baseline justify-between gap-5 border-t border-slate-200 pt-3">
                                <span className="font-bold text-slate-950">Grand Total</span>
                                <span className="tabular-nums text-base font-bold text-slate-950">{formatMoney(invoice.total, currency)}</span>
                            </div>

                            {hasPartialPayment ? (
                                <div className="mt-2 flex items-baseline justify-between gap-5 text-sm">
                                    <span className="text-slate-500">Payments Received</span>
                                    <span className="tabular-nums font-semibold">- {formatMoney(invoice.paid_amount, currency)}</span>
                                </div>
                            ) : null}
                        </div>

                        {hasPartialPayment ? (
                            <div className="flex items-center justify-between gap-5 border-t border-slate-200 px-5 py-2 text-slate-950">
                                <span className="font-bold tracking-wide">Balance Due</span>
                                <span className="tabular-nums text-base font-bold text-slate-950">{formatMoney(invoice.due_amount, currency)}</span>
                            </div>
                        ) : null}
                    </div>
                </section>

                {showPaymentsApplied && completedPayments.length > 1 ? (
                    <section className="mt-7">
                        <div className="invoice-keep-together mb-3 flex items-end justify-between gap-4">
                            <div>
                                <h3 className="font-bold text-slate-950">Payments Applied</h3>
                                <p className="text-xs text-slate-500">Completed payments and adjustments applied to this invoice.</p>
                            </div>
                            <p className="text-right text-xs text-slate-500">Status as of {formatDate(new Date())}</p>
                        </div>
                        <div className="overflow-hidden rounded-lg border border-slate-200">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-100 uppercase tracking-wide text-slate-600">
                                    <tr>
                                        <th className="px-3 py-2.5">Date</th>
                                        <th className="px-3 py-2.5">Receipt No.</th>
                                        <th className="px-3 py-2.5">Method</th>
                                        <th className="px-3 py-2.5">Method Info</th>
                                        <th className="px-3 py-2.5">Reference</th>
                                        <th className="px-3 py-2.5 text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                    {completedPayments.map((payment) => {
                                        const isDebit = payment.direction === "debit";

                                        return (
                                            <tr key={payment.id}>
                                                <td className="px-3 py-2.5 text-slate-600">{formatDate(payment.paid_at || payment.created_at)}</td>
                                                <td className="px-3 py-2.5 font-semibold text-slate-900">{payment.payment_no || "-"}</td>
                                                <td className="px-3 py-2.5 text-slate-600">{formatPaymentMethod(payment.method)}</td>
                                                <td className="px-3 py-2.5 text-slate-600">{payment.method_info || "-"}</td>
                                                <td className="px-3 py-2.5 text-slate-600">{payment.reference_no || "-"}</td>
                                                <td className={`px-3 py-2.5 text-right font-semibold ${isDebit ? "text-rose-700" : "text-slate-900"}`}>
                                                    {isDebit ? "- " : ""}{formatMoney(payment.amount, currency)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>
                ) : null}

                {(invoice.customer_note || invoice.terms) ? (
                    <section className="mt-7 space-y-5 border-t border-slate-200 pt-5">
                        {invoice.customer_note ? (
                            <div>
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Notes</h3>
                                <p className="mt-1 whitespace-pre-line text-xs leading-5 text-slate-600">{invoice.customer_note}</p>
                            </div>
                        ) : null}
                        {invoice.terms ? (
                            <div>
                                <RichTextContent value={invoice.terms} className="text-xs leading-5 text-slate-600" />
                            </div>
                        ) : null}
                    </section>
                ) : null}
            </article>
    );
}

function TotalRow({ label, value }) {
    return (
        <div className="flex items-baseline justify-between gap-5 py-1.5 text-sm">
            <span className="text-slate-500">{label}</span>
            <span className="tabular-nums font-semibold text-slate-800">{value}</span>
        </div>
    );
}
