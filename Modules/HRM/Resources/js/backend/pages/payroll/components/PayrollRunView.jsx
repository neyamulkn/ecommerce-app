import { CheckCircle2, RotateCcw, Wallet } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../../services/hrmService";
import DraftPayrollReview from "./DraftPayrollReview";
import MarkPayrollPaidModal from "./MarkPayrollPaidModal";
import SalarySheetModal from "./SalarySheetModal";

export default function PayrollRunView({ runId, onChanged, onBack }) {
    const can = useCan();
    const [run, setRun] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [payModalOpen, setPayModalOpen] = useState(false);
    const [payErrors, setPayErrors] = useState({});
    const [showDraftSheet, setShowDraftSheet] = useState(false);
    const confirmModal = useConfirmAlertModalHook();

    const load = () => {
        setLoading(true);
        hrmService.payroll.show(runId)
            .then((response) => setRun(response.data?.data || null))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load payroll run"))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); setShowDraftSheet(false); }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleChanged = () => {
        load();
        onChanged?.();
    };

    const runAction = async (action, label) => {
        setBusy(true);
        try {
            const response = await action();
            toastNotify.success(response.data?.message || "Saved.");
            handleChanged();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || `${label} failed`);
        } finally {
            setBusy(false);
        }
    };

    const confirmRunAction = async ({ title, message, confirmText, action, label, type = "info" }) => {
        const confirmed = await confirmModal.configAlertModal({
            title,
            message,
            type,
            confirmText,
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        await runAction(action, label);
        confirmModal.handleAlertClose();
    };

    const rejectRun = () => {
        openFormModal({
            mode: "create",
            title: "Send Payroll Back to Draft",
            buttonName: "Send Back",
            maxWidth: "sm:max-w-md",
            initialData: { comment: "" },
            fields: [
                { name: "comment", label: "Reason (optional)", type: "textarea", placeholder: "What needs to be corrected?" },
            ],
            onSubmit: async ({ inputValues }) => {
                try {
                    const response = await hrmService.payroll.reject(run.id, inputValues.comment || null);
                    toastNotify.success(response.data?.message || "Payroll sent back to draft.");
                    handleChanged();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Failed to send back");
                    throw error;
                }
            },
        });
    };

    const submitPayment = async (payment) => {
        setBusy(true);
        setPayErrors({});
        const formData = new FormData();
        formData.append("amount", run.total_net);
        formData.append("date", payment.date);
        formData.append("method", payment.method);
        if (payment.reference_no) formData.append("reference_no", payment.reference_no);
        if (payment.note) formData.append("note", payment.note);
        formData.append("meta", JSON.stringify(payment.meta || {}));
        if (payment.attachment) formData.append("attachment", payment.attachment);

        try {
            const response = await hrmService.payroll.markPaid(run.id, formData);
            toastNotify.success(response.data?.message || "Payroll run marked as paid.");
            setPayModalOpen(false);
            handleChanged();
        } catch (error) {
            setPayErrors(error.response?.data?.errors || {});
            toastNotify.error(error.response?.data?.message || "Mark as paid failed");
        } finally {
            setBusy(false);
        }
    };

    if (loading) return <p className="text-sm text-slate-400">Loading...</p>;
    if (!run) return <p className="text-sm text-slate-400">Payroll run not found.</p>;

    const canPrepare = can("hrm-payroll-manage") || can("hrm-payroll-prepare");
    const canApprove = can("hrm-payroll-manage") || can("hrm-payroll-approve");
    const canPay = can("hrm-payroll-manage") || can("hrm-payroll-pay");
    const currency = getDefaultCurrencyCode();

    if (run.status === "draft" && !showDraftSheet) {
        return <DraftPayrollReview run={run} canPrepare={canPrepare} onChanged={handleChanged} onBack={onBack} onPreviewSheet={() => setShowDraftSheet(true)} />;
    }

    return (
        <>
            <SalarySheetModal
                open
                run={run}
                onClose={run.status === "draft" ? () => setShowDraftSheet(false) : onBack}
                hasWorkflowAction={(canApprove && run.status === "review") || (canPay && run.status === "approved")}
                actions={(
                    <>
                        {canApprove && run.status === "review" ? <Button type="button" variant="outline" size="sm" disabled={busy} className="gap-1" onClick={rejectRun}><RotateCcw size={14} /> Send Back to Draft</Button> : null}
                        {canApprove && run.status === "review" ? <Button type="button" size="sm" disabled={busy} className="gap-1" onClick={() => confirmRunAction({ title: "Approve Payroll", message: `Approve payroll with a net payable amount of ${money(run.total_net, currency)}?`, confirmText: "Approve Payroll", action: () => hrmService.payroll.approve(run.id), label: "Approve payroll", type: "success" })}><CheckCircle2 size={14} /> Approve Payroll</Button> : null}
                        {canPay && run.status === "approved" ? <Button type="button" size="sm" disabled={busy} className="gap-1" onClick={() => setPayModalOpen(true)}><Wallet size={14} /> Mark as Paid</Button> : null}
                    </>
                )}
            />

            <MarkPayrollPaidModal
                open={payModalOpen}
                run={run}
                saving={busy}
                errors={payErrors}
                onClose={() => setPayModalOpen(false)}
                onSubmit={submitPayment}
            />

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}
