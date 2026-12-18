import { inputClass } from "../expenseFormUtils";
import ExpenseFormField from "./ExpenseFormField";

export default function ExpenseCustomerChargeSection({ form, errors, customerChargesEnabled, totalAmount, invoiceCreation = "manual", invoiceStatus = "draft", onPatch }) {
    return (
        <>
            {form.customer_id && (customerChargesEnabled || form.is_billable) ? (
                <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-4">
                    <label className="flex cursor-pointer items-start gap-3">
                        <input type="checkbox" checked={form.is_billable} disabled={!customerChargesEnabled} onChange={(event) => onPatch({ is_billable: event.target.checked, charge_amount: null })} className="mt-0.5 size-4 accent-blue-600" />
                        <span><span className="block text-sm font-semibold text-slate-800">Charge to Customer</span><span className="mt-0.5 block text-xs text-slate-500">Collect this cost from the customer? Leave off if it is already included in the agreed price.</span></span>
                    </label>
                    {form.is_billable ? <div className="mt-3 max-w-xs"><ExpenseFormField label={`Customer Charge Amount (${form.currency})`} required error={errors.charge_amount}><input name="charge_amount" type="number" min="0.01" step="0.01" required disabled={!customerChargesEnabled} value={form.charge_amount ?? totalAmount} onChange={(event) => onPatch({ charge_amount: event.target.value })} className={inputClass(errors.charge_amount)} /></ExpenseFormField><p className="mt-2 text-xs text-slate-500">{invoiceCreation === "automatic" ? "An invoice is created when this expense is approved." : "After saving, use Add to Invoice."} {invoiceStatus === "issued" ? "New invoices are issued and increase customer due." : "New invoices remain draft until issued."}</p></div> : null}
                    {!customerChargesEnabled ? <p className="mt-2 text-xs text-slate-500">Customer charges are disabled in Finance Settings. This existing charge is preserved.</p> : null}
                    {errors.is_billable ? <p className="mt-2 text-xs text-rose-600">{errors.is_billable}</p> : null}
                </div>
            ) : null}
        </>
    );
}
