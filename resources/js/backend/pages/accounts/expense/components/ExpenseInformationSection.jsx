import CurrencyBadge from "@backend/components/finance/CurrencyBadge";
import RelatedRecordSelect from "@backend/components/input/RelatedRecordSelect";
import SupplierSelect from "@backend/components/input/SupplierSelect";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { inputClass } from "../expenseFormUtils";
import ExpenseFormField from "./ExpenseFormField";

function addDays(date, days) {
    if (!date) return "";
    const [year, month, day] = date.split("-").map(Number);
    const value = new Date(Date.UTC(year, month - 1, day));
    value.setUTCDate(value.getUTCDate() + Number(days || 0));
    return value.toISOString().slice(0, 10);
}

export default function ExpenseInformationSection({
    form,
    errors,
    sourceOptions,
    sourceLocked,
    hideSource = false,
    recentPayees = [],
    defaultDueDays = 7,
    dueDateRequired,
    outstandingAmount = 0,
    totalAmount = 0,
    onPatch,
    onSourceTypeChange,
}) {
    return (
        <section className="grid gap-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2 lg:grid-cols-4 dark:border-cDarkCharcoal dark:bg-cDarkView">
            <div className="col-span-full flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-cDarkCharcoal">
                <div>
                    <h2 className="font-bold text-slate-900 dark:text-white">Expense Information</h2>
                    <p className="mt-1 text-xs text-slate-500">Enter when the cost occurred, who it was paid to, and the supplier reference.</p>
                </div>
                <CurrencyBadge currency={form.currency} />
            </div>

            {hideSource ? (
                <>
                    <input type="hidden" name="module_key" value={form.module_key} readOnly />
                    <input type="hidden" name="source_type" value={form.source_id ? form.source_type : ""} readOnly />
                    <input type="hidden" name="source_id" value={form.source_id} readOnly />
                </>
            ) : (
                <div className="md:col-span-2">
                    <div className="mb-1 flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-slate-700 dark:text-cGray200">Expense For <span className="text-rose-500" aria-hidden="true">*</span></p>
                        {sourceLocked ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-cDarkBody">Linked record</span> : null}
                    </div>
                    <RelatedRecordSelect
                        className={form.source_type === "general" ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}
                        disabled={sourceLocked}
                        recordDisabled={form.source_type === "general"}
                        hideRecord={form.source_type === "general"}
                        autoOpenRecord
                        showFinancialSummary
                        showSourceSelect
                        sourceOptions={sourceOptions}
                        sourcePlaceholder="Select expense source"
                        recordPlaceholder="Select related record"
                        recordSearchPlaceholder="Search reference or customer..."
                        emptyText="No related records found."
                        sourceKey={form.source_type}
                        value={form.source_id}
                        onSourceChange={onSourceTypeChange}
                        onChange={(sourceId) => onPatch({ source_id: sourceId, customer_id: null, is_billable: false, charge_amount: null })}
                    />
                    <input type="hidden" name="source_id" value={form.source_id} required={form.source_type !== "general"} readOnly />
                    {errors.source_id || errors.source_type ? <p className="mt-1 text-xs text-rose-600">{errors.source_id || errors.source_type}</p> : null}
                </div>
            )}

            <ExpenseFormField label="Expense Date" required error={errors.expense_date} className={hideSource ? "lg:col-span-2" : ""}>
                <input type="date" name="expense_date" required value={form.expense_date} className={inputClass(errors.expense_date)} onChange={(event) => onPatch({ expense_date: event.target.value })} />
            </ExpenseFormField>
            <ExpenseFormField label="Due Date" required={dueDateRequired} error={errors.due_date} className={hideSource ? "lg:col-span-2" : ""}>
                <input type="date" name="due_date" required={dueDateRequired} min={form.expense_date} value={form.due_date} className={inputClass(errors.due_date)} onChange={(event) => onPatch({ due_date: event.target.value })} />
                {Number(totalAmount) > 0 ? (
                    <p className={`mt-1.5 text-[11px] ${dueDateRequired ? "text-amber-600" : "text-emerald-600"}`}>
                        {dueDateRequired
                            ? `${formatCurrency(outstandingAmount, form.currency)} will remain unpaid. Choose when payment is due.`
                            : "No due date is required because this expense will be fully paid."}
                    </p>
                ) : null}
            </ExpenseFormField>

            <div className="lg:col-span-2">
                <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="text-sm font-medium text-slate-700 dark:text-cGray200">Supplier / Payee <span className="text-rose-500" aria-hidden="true">*</span></p>
                        <p className="mt-0.5 text-[11px] text-slate-400">Choose a saved supplier or enter a one-time recipient.</p>
                    </div>
                    <div className="inline-flex w-fit rounded-lg bg-slate-100 p-1 text-xs font-semibold dark:bg-cDarkBody">
                        <PayeeModeButton active={form.payee_mode === "custom"} onClick={() => onPatch({ payee_mode: "custom", supplier_id: "", supplier_name: "" })}>
                            One-time Payee
                        </PayeeModeButton>
                        <PayeeModeButton active={form.payee_mode === "supplier"} onClick={() => onPatch({ payee_mode: "supplier", paid_to: "" })}>
                            Existing Supplier
                        </PayeeModeButton>
                    </div>
                </div>

                {form.payee_mode === "supplier" ? (
                    <SupplierSelect
                        name="supplier_id"
                        required
                        value={form.supplier_id}
                        className={errors.supplier_id ? "border-rose-300" : ""}
                        onChange={(supplierId, option) => {
                            const supplier = option?.supplier;
                            onPatch({
                                supplier_id: supplierId,
                                supplier_name: supplier?.name || option?.label || "",
                                due_date: addDays(form.expense_date, supplier?.payment_terms_days ?? defaultDueDays),
                            });
                        }}
                    />
                ) : (
                    <div>
                        <input
                            name="paid_to"
                            required
                            maxLength={255}
                            value={form.paid_to}
                            className={inputClass(errors.paid_to)}
                            placeholder="Employee, authority, or one-time recipient"
                            onChange={(event) => onPatch({ paid_to: event.target.value })}
                        />
                        {recentPayees.length ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-medium text-slate-400">Recent:</span>
                                {recentPayees.map((payee) => (
                                    <button
                                        key={payee}
                                        type="button"
                                        title={`Use ${payee}`}
                                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${form.paid_to === payee ? "border-cPrimary200 bg-cPrimary50 text-cPrimary700" : "border-slate-200 text-slate-500 hover:border-cPrimary200 hover:text-cPrimary700"}`}
                                        onClick={() => onPatch({ paid_to: payee })}
                                    >
                                        {payee}
                                    </button>
                                ))}
                            </div>
                        ) : null}
                    </div>
                )}
                {(errors.supplier_id || errors.paid_to) ? <p className="mt-1 text-xs text-rose-600">{errors.supplier_id || errors.paid_to}</p> : null}
            </div>

            <ExpenseFormField label="Bill / Receipt No." error={errors.reference_no}>
                <input name="reference_no" maxLength={120} value={form.reference_no} className={inputClass(errors.reference_no)} placeholder="e.g. BILL-1024" onChange={(event) => onPatch({ reference_no: event.target.value })} />
            </ExpenseFormField>

        </section>
    );
}

function PayeeModeButton({ active, children, onClick }) {
    return (
        <button
            type="button"
            aria-pressed={active}
            className={`rounded-md px-3 py-1.5 transition-colors ${active ? "bg-white text-cPrimary700 shadow-sm dark:bg-cDarkView" : "text-slate-500 hover:text-slate-700"}`}
            onClick={onClick}
        >
            {children}
        </button>
    );
}
