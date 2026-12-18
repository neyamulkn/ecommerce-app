import { ArrowLeft } from "lucide-react";
import { useRef } from "react";
import { useParams, useSearchParams } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import InvoiceTotalsPanel from "@backend/pages/invoice/components/InvoiceTotalsPanel";
import { toastNotify } from "@backend/utils/toast";

import ExpenseCustomerChargeSection from "./components/ExpenseCustomerChargeSection";
import ExpenseDocumentsSection from "./components/ExpenseDocumentsSection";
import ExpenseInformationSection from "./components/ExpenseInformationSection";
import ExpenseItemsSection from "./components/ExpenseItemsSection";
import ExpensePaymentSection from "./components/ExpensePaymentSection";
import { duplicateExpenseWarning } from "./expenseFormUtils";
import useExpenseForm from "./hooks/useExpenseForm";

export default function ExpenseFormPage() {
    const { id } = useParams();
    const can = useCan();
    const canApproveExpense = can("expenses-approve");
    const canPayExpense = can("expenses-pay");
    const [searchParams] = useSearchParams();
    const formRef = useRef(null);
    const duplicateConfirm = useConfirmAlertModalHook();
    const expenseForm = useExpenseForm({ expenseId: id, searchParams });
    const validationDependency = `${expenseForm.loading}:${expenseForm.form.items.length}:${expenseForm.form.pay_now}:${expenseForm.form.source_type}:${expenseForm.form.payee_mode}:${expenseForm.form.supplier_id}:${expenseForm.form.is_billable}`;
    const { errors: clientErrors, validateAllInputs } = useValidatorHook(formRef, validationDependency);

    if (expenseForm.loading) {
        return <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">Loading expense...</div>;
    }

    const { form } = expenseForm;
    const isApprovedExpense = Boolean(id) && form.status === "approved";
    const paidAmount = Number(form.existing_paid_amount || 0) + (form.pay_now ? Number(form.payment.amount || 0) : 0);
    const needsDueDate = expenseForm.totalPreview.total > 0
        ? paidAmount < expenseForm.totalPreview.total
        : !form.pay_now;
    const normalizedClientErrors = Object.fromEntries(
        Object.entries(clientErrors).map(([field, messages]) => [field, Array.isArray(messages) ? messages[0] : messages]),
    );
    const errors = { ...normalizedClientErrors, ...expenseForm.errors };
    const submit = async (action) => {
        if (Object.keys(validateAllInputs()).length) {
            toastNotify.warning("Please fix the highlighted fields.");
            return;
        }

        if (action === "approve") {
            const duplicate = await expenseForm.findDuplicate();
            if (duplicate) {
                const accepted = await duplicateConfirm.configAlertModal({
                    title: "Possible Duplicate Expense",
                    message: duplicateExpenseWarning(duplicate),
                    type: "warning",
                    confirmText: "Save Anyway",
                    cancelText: "Review Expense",
                });
                if (!accepted) return;
                duplicateConfirm.handleAlertClose();
            }
        }

        expenseForm.submit(action);
    };

    return (
        <div className="min-h-screen">
            <div className="mx-auto ">
                <header className="mb-6 flex items-start gap-3">
                    <button type="button" title="Back to expenses" onClick={expenseForm.cancel} className="mt-1 rounded-lg border bg-white p-2 text-slate-600">
                        <ArrowLeft size={18} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">{id ? "Edit Expense" : "Add Expense"}</h1>
                        <p className="text-sm text-slate-500">Record a supplier bill or operational liability; payment can be made now or later.</p>
                    </div>
                </header>

                <form ref={formRef} noValidate onSubmit={(event) => event.preventDefault()} className="space-y-5">
                    <ExpenseInformationSection
                        form={form}
                        errors={errors}
                        sourceOptions={expenseForm.sourceOptions}
                        recentPayees={expenseForm.recentPayees}
                        defaultDueDays={expenseForm.defaultDueDays}
                        sourceLocked={expenseForm.sourceLocked}
                        dueDateRequired={needsDueDate}
                        outstandingAmount={Math.max(0, expenseForm.totalPreview.total - paidAmount)}
                        totalAmount={expenseForm.totalPreview.total}
                        onPatch={expenseForm.patch}
                        onSourceTypeChange={expenseForm.changeSourceType}
                    />

                    <ExpenseItemsSection
                        form={form}
                        categories={expenseForm.categories}
                        quickCategories={expenseForm.quickCategories}
                        errors={errors}
                        onAdd={expenseForm.addItem}
                        onRemove={expenseForm.removeItem}
                        onUpdate={expenseForm.updateItem}
                        onCategoryChange={expenseForm.changeCategory}
                    />

                    <div className="grid gap-5 lg:grid-cols-12">
                        <ExpenseDocumentsSection
                            internalNote={form.internal_note}
                            error={errors.internal_note}
                            onChange={expenseForm.patch}
                        />
                        <div className="space-y-5 lg:col-span-5">
                            <InvoiceTotalsPanel
                                items={form.items}
                                totals={form.totals}
                                calculatedTotals={expenseForm.totalPreview}
                                currency={form.currency}
                                fullWidth
                                variant="expense"
                                onChange={expenseForm.changeTotals}
                            />
                            <ExpenseCustomerChargeSection form={form} errors={errors} customerChargesEnabled={expenseForm.customerChargesEnabled} totalAmount={expenseForm.totalPreview.total} invoiceCreation={expenseForm.invoiceCreation} invoiceStatus={expenseForm.invoiceStatus} onPatch={expenseForm.patch} />
                            {canPayExpense && (
                                <ExpensePaymentSection
                                    form={form}
                                    total={expenseForm.totalPreview.total}
                                    currency={form.currency}
                                    errors={errors}
                                    onPatch={expenseForm.patch}
                                    onChange={expenseForm.changePayment}
                                />
                            )}
                        </div>
                    </div>

                    <div className="sticky bottom-0 z-20 flex flex-wrap justify-end gap-3 border-t border-slate-200 bg-white/95 py-4 backdrop-blur">
                        <Button type="button" variant="ghost" disabled={expenseForm.saving || expenseForm.checkingDuplicate} title="Cancel expense" onClick={expenseForm.cancel} className="h-10 rounded-lg px-4 font-semibold">
                            Cancel
                        </Button>
                        {!isApprovedExpense && <Button type="button" variant="outline" disabled={expenseForm.saving || expenseForm.checkingDuplicate} title="Save expense draft" onClick={() => submit("draft")} className="h-10 rounded-lg px-4 font-semibold">
                            Save Draft
                        </Button>}
                        {isApprovedExpense && (
                            <Button type="button" disabled={expenseForm.saving} title="Update expense" onClick={() => submit("draft")} className="h-10 rounded-lg px-5 font-semibold">
                                {expenseForm.saving ? "Saving..." : "Update Expense"}
                            </Button>
                        )}
                        {canApproveExpense && !isApprovedExpense && (
                            <Button type="button" disabled={expenseForm.saving || expenseForm.checkingDuplicate} title="Approve and save expense" onClick={() => submit("approve")} className="h-10 rounded-lg px-5 font-semibold">
                                {expenseForm.checkingDuplicate ? "Checking..." : expenseForm.saving ? "Saving..." : "Save Expense"}
                            </Button>
                        )}
                    </div>
                </form>

                <ConfirmAlertModal
                    alertModalContent={duplicateConfirm.alertModalContent}
                    handleAlertConfirm={duplicateConfirm.handleAlertConfirm}
                    handleAlertClose={duplicateConfirm.handleAlertClose}
                />
            </div>
        </div>
    );
}
