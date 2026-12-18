import { ArrowLeft, FileText, Loader2, Send, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Input } from "@backend/components/ui/input";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../../services/hrmService";
import { runPeriodLabel } from "../payrollPeriod";

export default function DraftPayrollReview({ run, canPrepare = true, onChanged, onBack, onPreviewSheet }) {
    const currency = getDefaultCurrencyCode();
    const [drafts, setDrafts] = useState({});
    const [savingItemId, setSavingItemId] = useState(null);
    const [busy, setBusy] = useState(false);
    const confirmModal = useConfirmAlertModalHook();

    const draftValue = (item, field) => {
        const draft = drafts[item.id]?.[field];
        return draft !== undefined ? draft : (item[field] ?? (field === "notes" ? "" : 0));
    };

    const setDraftValue = (itemId, field, value) => {
        setDrafts((current) => ({ ...current, [itemId]: { ...current[itemId], [field]: value } }));
    };

    const saveField = async (item, field) => {
        const draft = drafts[item.id]?.[field];
        if (draft === undefined) return;

        const isNotes = field === "notes";
        const normalizedDraft = isNotes ? draft : (Number(draft) || 0);
        const committed = isNotes ? (item.notes || "") : Number(item[field]);
        if (normalizedDraft === committed) return;

        const payload = isNotes ? { notes: draft || null } : { [field]: normalizedDraft };

        setSavingItemId(item.id);
        try {
            await hrmService.payroll.updateItem(item.id, payload);
            onChanged?.();
            setDrafts((current) => {
                const next = { ...current };
                if (next[item.id]) {
                    const { [field]: _removed, ...rest } = next[item.id];
                    next[item.id] = rest;
                }
                return next;
            });
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Update failed");
        } finally {
            setSavingItemId(null);
        }
    };

    const submitForApproval = async () => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Submit Payroll for Approval",
            message: "The calculated payroll will be locked for editing once it is submitted for approval.",
            type: "info",
            confirmText: "Submit for Approval",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        setBusy(true);
        try {
            const response = await hrmService.payroll.review(run.id);
            toastNotify.success(response.data?.message || "Submitted for approval.");
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Submit failed");
        } finally {
            setBusy(false);
            confirmModal.handleAlertClose();
        }
    };

    const deleteDraft = async () => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Payroll Draft",
            message: `Delete this draft for ${runPeriodLabel(run)}? This cannot be undone — any salary advances it claimed will be released back for the next run.`,
            type: "danger",
            confirmText: "Yes, Delete",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        setBusy(true);
        try {
            await hrmService.payroll.deleteDraft(run.id);
            toastNotify.success("Payroll draft deleted.");
            onBack?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Delete failed");
        } finally {
            setBusy(false);
            confirmModal.handleAlertClose();
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Back to payroll" title="Back to payroll" onClick={onBack}><ArrowLeft size={17} /></Button>
                    <div>
                        <h3 className="text-lg font-semibold text-slate-900">{runPeriodLabel(run)}</h3>
                        <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600">Draft &middot; {run.frequency || "monthly"}</span>
                    </div>
                </div>
                <div className="flex gap-2">
                    {canPrepare ? <Button type="button" variant="outline" size="sm" disabled={busy} className="gap-1 text-red-600 hover:text-red-700" onClick={deleteDraft}><Trash2 size={14} /> Delete Draft</Button> : null}
                    <Button type="button" variant="outline" size="sm" disabled={busy} className="gap-1" onClick={onPreviewSheet}><FileText size={14} /> Prepare Salary Sheet</Button>
                    {canPrepare ? <Button type="button" size="sm" disabled={busy || !run.items?.length} className="gap-1" onClick={submitForApproval}><Send size={14} /> Submit for Approval</Button> : null}
                </div>
            </div>

            {run.review_comment ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 shadow-sm">
                    <strong>Sent back for correction:</strong> {run.review_comment}
                </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
                <SummaryCard label="Total Gross" value={money(run.total_gross, currency)} tone="text-slate-800" />
                <SummaryCard label="Total Deductions" value={money(run.total_deductions, currency)} tone="text-red-600" />
                <SummaryCard label="Total Net Payable" value={money(run.total_net, currency)} tone="text-emerald-600" />
            </div>

            <p className="text-xs text-slate-400">{canPrepare ? "Bonus, Other Deduction, and Comment are editable — changes save automatically when you leave the field. Everything else is calculated from attendance, leave, and shift data." : "This draft is awaiting preparation by a payroll preparer before it can be submitted for approval."}</p>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full min-w-240 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Employee</th>
                            <th className="px-4 py-3 text-right">Basic</th>
                            <th className="px-4 py-3 text-right">Allowances</th>
                            <th className="px-4 py-3 text-right">Overtime</th>
                            <th className="px-4 py-3 text-right">Bonus</th>
                            <th className="px-4 py-3 text-right">Auto Deductions</th>
                            <th className="px-4 py-3 text-right">Other Deduction</th>
                            <th className="px-4 py-3">Comment</th>
                            <th className="px-4 py-3 text-right">Net Salary</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {run.items?.map((item) => {
                            const autoDeductions = Number(item.attendance_deduction) + Number(item.unpaid_leave_deduction) + Number(item.late_deduction) + Number(item.advance_deduction);
                            const saving = savingItemId === item.id;

                            return (
                                <tr key={item.id} className="transition hover:bg-slate-50">
                                    <td className="px-4 py-3 font-medium text-slate-800">{item.employee?.name}<div className="text-xs font-normal text-slate-400">{item.employee?.employee_number}</div></td>
                                    <td className="px-4 py-3 text-right text-slate-500">{money(item.basic_salary, currency)}</td>
                                    <td className="px-4 py-3 text-right text-slate-500">{money(item.allowances, currency)}</td>
                                    <td className="px-4 py-3 text-right text-slate-500">{money(item.overtime_pay, currency)}</td>
                                    <td className="px-4 py-3 text-right">
                                        {canPrepare ? (
                                            <Input
                                                type="number"
                                                min="0"
                                                className="h-8 w-24 text-right"
                                                value={draftValue(item, "bonus")}
                                                onChange={(e) => setDraftValue(item.id, "bonus", e.target.value)}
                                                onBlur={() => saveField(item, "bonus")}
                                            />
                                        ) : money(item.bonus, currency)}
                                    </td>
                                    <td className="px-4 py-3 text-right text-slate-500" title="Attendance + unpaid leave + late + advance deductions">{money(autoDeductions, currency)}</td>
                                    <td className="px-4 py-3 text-right">
                                        {canPrepare ? (
                                            <Input
                                                type="number"
                                                min="0"
                                                className="h-8 w-24 text-right"
                                                value={draftValue(item, "other_deduction")}
                                                onChange={(e) => setDraftValue(item.id, "other_deduction", e.target.value)}
                                                onBlur={() => saveField(item, "other_deduction")}
                                            />
                                        ) : money(item.other_deduction, currency)}
                                    </td>
                                    <td className="px-4 py-3">
                                        {canPrepare ? (
                                            <Input
                                                type="text"
                                                placeholder="Add a note..."
                                                className="h-8 w-40"
                                                value={draftValue(item, "notes")}
                                                onChange={(e) => setDraftValue(item.id, "notes", e.target.value)}
                                                onBlur={() => saveField(item, "notes")}
                                            />
                                        ) : (item.notes || "-")}
                                    </td>
                                    <td className="px-4 py-3 text-right font-semibold text-emerald-600">
                                        <span className="inline-flex items-center gap-1.5">
                                            {saving && <Loader2 size={12} className="animate-spin text-slate-400" />}
                                            {money(item.net_salary, currency)}
                                        </span>
                                    </td>
                                </tr>
                            );
                        })}
                        {!run.items?.length && <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-400">No employees in this run.</td></tr>}
                    </tbody>
                </table>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function SummaryCard({ label, value, tone }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs text-slate-500">{label}</div>
            <div className={`mt-1 text-xl font-bold tabular-nums ${tone}`}>{value}</div>
        </div>
    );
}
