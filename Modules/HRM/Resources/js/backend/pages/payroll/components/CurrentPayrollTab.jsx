import { AlertTriangle, CalendarDays, LoaderCircle, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatCurrency, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { formatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { hrmService, MONTH_NAMES, PAYROLL_STATUSES } from "../../../services/hrmService";
import HistoryTab from "./HistoryTab";
import PayrollRunView from "./PayrollRunView";

const FREQUENCIES = [
    { value: "monthly", label: "Monthly", description: "One calendar month" },
    { value: "weekly", label: "Weekly", description: "7-day period" },
    { value: "biweekly", label: "Biweekly", description: "14-day period" },
];

function periodEndFor(frequency, periodStart) {
    if (!periodStart) return null;
    const days = frequency === "weekly" ? 6 : 13;
    const end = new Date(`${periodStart}T00:00:00`);
    end.setDate(end.getDate() + days);
    return getAdminDateInputValue(end);
}

function formatRange(start, end) {
    if (!start || !end) return "";
    const startLabel = formatDate(start);
    const endLabel = formatDate(end);
    return `${startLabel} - ${endLabel}`;
}

export default function CurrentPayrollTab({ viewingRunId, onViewingRunChange }) {
    const can = useCan();
    const canPrepare = can("hrm-payroll-manage") || can("hrm-payroll-prepare");
    const now = new Date();
    const [frequency, setFrequency] = useState("monthly");
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [periodStart, setPeriodStart] = useState(getAdminDateInputValue(now));
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
    const [preview, setPreview] = useState(null);
    const [activeFrequencies, setActiveFrequencies] = useState(null);
    const previewRequestRef = useRef(0);
    const confirmModal = useConfirmAlertModalHook();

    const availableFrequencies = activeFrequencies?.length
        ? FREQUENCIES.filter((item) => activeFrequencies.includes(item.value))
        : FREQUENCIES;
    const hasCycleChoice = availableFrequencies.length > 1;

    const isMonthly = frequency === "monthly";
    const periodEnd = periodEndFor(frequency, periodStart);
    const periodParams = () => isMonthly
        ? { frequency, month, year }
        : { frequency, period_start: periodStart };

    const checkExisting = () => {
        if (viewingRunId) return;
        if (!isMonthly && !periodStart) return;
        const requestId = ++previewRequestRef.current;
        setLoading(true);
        setPreview(null);
        hrmService.payroll.preview(periodParams())
            .then((response) => {
                if (requestId !== previewRequestRef.current) return;
                const data = response.data?.data || null;
                setPreview(data);
            })
            .catch((error) => {
                if (requestId !== previewRequestRef.current) return;
                toastNotify.error(error.response?.data?.message || "Failed to check this payroll period");
            })
            .finally(() => {
                if (requestId === previewRequestRef.current) setLoading(false);
            });
    };

    useEffect(() => { checkExisting(); }, [frequency, month, year, periodStart]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (viewingRunId) previewRequestRef.current += 1;
    }, [viewingRunId]);

    // Only offer a Pay Cycle to pick from among cycles that actually have an
    // employee assigned (Employees → Job & Salary → Payment Frequency) — a
    // company running only Monthly payroll shouldn't see Weekly/Biweekly as
    // live choices. Among the cycles actually in use, prefer whichever the
    // admin configured as default (HRM Settings → Payroll).
    useEffect(() => {
        Promise.all([
            hrmService.payroll.activeFrequencies().catch(() => ({ data: { data: [] } })),
            hrmService.settings.show().catch(() => ({ data: { data: {} } })),
        ]).then(([frequenciesResponse, settingsResponse]) => {
            const inUse = frequenciesResponse.data?.data || [];
            setActiveFrequencies(inUse);

            const defaultFrequency = settingsResponse.data?.data?.settings?.payroll?.default_frequency;
            const nextFrequency = inUse.includes(defaultFrequency) ? defaultFrequency : (inUse[0] || "monthly");
            setFrequency(nextFrequency);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const generate = async () => {
        if (!preview?.can_generate) return;

        const regenerating = preview.existing_run?.status === "draft";

        const confirmed = await confirmModal.configAlertModal({
            title: regenerating ? "Regenerate Payroll Draft" : "Generate Payroll Draft",
            message: regenerating
                ? `Refresh salary, attendance, leave, overtime, and advance calculations for ${preview.employee_count} employee(s)?`
                : `Generate payroll for ${preview.employee_count} employee(s) for ${periodLabel}? You'll be able to review and adjust it before submitting for approval.`,
            type: regenerating ? "warning" : "info",
            confirmText: regenerating ? "Regenerate Draft" : "Generate Draft",
            cancelText: "Cancel",
        });
        if (!confirmed) return;

        setGenerating(true);
        try {
            const response = await hrmService.payroll.generate(periodParams());
            toastNotify.success(response.data?.message || "Payroll run generated.");
            setHistoryRefreshKey((current) => current + 1);
            onViewingRunChange(response.data?.data?.id);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to generate payroll");
        } finally {
            setGenerating(false);
            confirmModal.handleAlertClose();
        }
    };

    const resetToPicker = () => {
        onViewingRunChange(null);
    };

    const openRunSheet = (runId) => {
        onViewingRunChange(runId);
    };

    const handleRunChanged = () => {
        setHistoryRefreshKey((current) => current + 1);
    };

    const periodLabel = isMonthly ? `${MONTH_NAMES[month - 1]} ${year}` : formatRange(periodStart, periodEnd);
    const existingStatus = preview?.existing_run?.status;
    const existingStatusLabel = PAYROLL_STATUSES.find((item) => item.value === existingStatus)?.label;
    const generateLabel = generating
        ? (existingStatus === "draft" ? "Regenerating..." : "Generating...")
        : existingStatus === "draft"
            ? "Regenerate Payroll"
            : existingStatus
                ? "View Salary Sheet"
                : "Generate Payroll";
    const handlePrimaryAction = () => {
        if (existingStatus && existingStatus !== "draft") {
            openRunSheet(preview.existing_run.id);
            return;
        }

        generate();
    };

    if (viewingRunId) {
        return (
            <div>
                <PayrollRunView
                    runId={viewingRunId}
                    onChanged={handleRunChanged}
                    onBack={resetToPicker}
                />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-5 py-4">
                    <h2 className="text-base font-semibold text-slate-900">Generate Payroll</h2>
                    <p className="mt-0.5 text-sm text-slate-500">Choose the employee pay cycle and payroll period.</p>
                </div>

                <div className={`grid gap-5 p-5 lg:items-end lg:justify-start ${isMonthly ? "lg:grid-cols-[220px_280px_auto]" : "lg:grid-cols-[220px_520px_auto]"}`}>
                    <div>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">Pay Cycle</label>
                        {hasCycleChoice ? (
                            <select
                                aria-label="Pay cycle"
                                className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                                value={frequency}
                                disabled={generating}
                                onChange={(event) => { setFrequency(event.target.value); resetToPicker(); }}
                            >
                                {availableFrequencies.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                            </select>
                        ) : (
                            <div className="flex h-11 items-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-600" title="Only one pay cycle is currently in use — set an employee's Payment Frequency differently to unlock this choice.">
                                {FREQUENCIES.find((item) => item.value === frequency)?.label || "Monthly"}
                            </div>
                        )}
                    </div>

                    <div className={isMonthly ? "w-full max-w-[280px]" : "w-full max-w-[520px]"}>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">Pay Period</label>
                        {isMonthly ? (
                            <input
                                aria-label="Payroll month and year"
                                type="month"
                                min="2000-01"
                                max="2100-12"
                                className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                                value={`${year}-${String(month).padStart(2, "0")}`}
                                onChange={(event) => {
                                    const [nextYear, nextMonth] = event.target.value.split("-").map(Number);
                                    if (nextYear && nextMonth) {
                                        setYear(nextYear);
                                        setMonth(nextMonth);
                                    }
                                }}
                            />
                        ) : (
                            <div className="grid grid-cols-[minmax(0,1fr)_minmax(130px,0.8fr)] gap-2">
                                <input aria-label="Payroll period start" type="date" className="h-11 rounded-lg border border-input bg-background px-3 text-sm" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} />
                                <div className="flex h-11 items-center gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 text-sm text-slate-600">
                                    <CalendarDays size={14} className="shrink-0 text-slate-400" />
                                    <span className="truncate">{periodEnd ? formatRange(periodStart, periodEnd).split(" - ")[1] : "End date"}</span>
                                </div>
                            </div>
                        )}
                    </div>

                    {canPrepare || (existingStatus && existingStatus !== "draft") ? (
                        <Button
                            type="button"
                            size="lg"
                            disabled={loading || generating || (!preview?.existing_run && !preview?.can_generate) || (existingStatus === "draft" && !preview?.can_generate)}
                            className="h-11 min-w-44 gap-2"
                            onClick={handlePrimaryAction}
                        >
                            {generating ? <LoaderCircle size={15} className="animate-spin" /> : null} {generateLabel}
                        </Button>
                    ) : null}
                </div>

                <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs text-slate-500">
                    <strong className="font-semibold text-slate-700">{FREQUENCIES.find((item) => item.value === frequency)?.label}</strong> &middot; {FREQUENCIES.find((item) => item.value === frequency)?.description}. Includes employees using this Payment Frequency in Employees &rarr; Job &amp; Salary.
                </div>
            </section>

            {loading ? (
                <p className="text-sm text-slate-400">Checking for an existing run...</p>
            ) : (
                <PayrollPreview preview={preview} periodLabel={periodLabel} />
            )}

            <section className="space-y-3 border-t border-slate-200 pt-5">
                <div>
                    <h2 className="text-base font-semibold text-slate-900">Payroll History</h2>
                    <p className="text-sm text-slate-500">Open any prepared salary sheet. Paid payroll amounts remain read-only.</p>
                </div>
                <HistoryTab onView={openRunSheet} refreshKey={historyRefreshKey} />
            </section>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function PayrollPreview({ preview, periodLabel }) {
    if (!preview) {
        return <p className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">Payroll preview is unavailable.</p>;
    }

    const currency = getDefaultCurrencyCode();
    const existingStatus = preview.existing_run?.status;
    const existingStatusLabel = PAYROLL_STATUSES.find((item) => item.value === existingStatus)?.label || existingStatus;
    const isProcessed = existingStatus && existingStatus !== "draft";
    const title = existingStatus === "draft"
        ? `${periodLabel} payroll draft already exists`
        : existingStatus
            ? `${periodLabel} payroll is ${existingStatusLabel}`
            : `${periodLabel} is ready`;
    const processedDescriptions = {
        review: "This payroll is waiting for approval. Use View Salary Sheet to review it.",
        approved: "This payroll is approved and ready to be marked as paid. Use View Salary Sheet to continue.",
        paid: "This payroll is completed and locked. Use View Salary Sheet to open the final copy.",
    };
    const description = existingStatus === "draft"
        ? "Regenerate to refresh attendance, leave, overtime and approved advances; the updated salary sheet will open automatically."
        : existingStatus
            ? (processedDescriptions[existingStatus] || "Open its prepared salary sheet using the button above.")
            : "Review the employee checks below before generating a payroll draft.";

    return (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 capitalize">{title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{description}</p>
                </div>
                {!isProcessed ? (
                    <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
                        <Users size={15} className="text-cPrimary600" /> {preview.employee_count} employees
                    </div>
                ) : (
                    <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-cPrimary700 ring-1 ring-slate-200">{existingStatusLabel}</span>
                )}
            </div>

            {!isProcessed ? (
                <div className="grid gap-2 text-xs sm:grid-cols-3">
                    <PreviewMetric label="Zero salary" value={preview.zero_salary_count} warning={preview.zero_salary_count > 0} />
                    <PreviewMetric label="Missing payment method" value={preview.missing_payment_method_count} warning={preview.missing_payment_method_count > 0} />
                    <PreviewMetric label="Approved advances" value={`${preview.approved_advance_count} · ${formatCurrency(preview.approved_advance_amount, currency)}`} />
                </div>
            ) : null}

            {!isProcessed && preview.overlapping_run ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    <span className="flex items-center gap-2"><AlertTriangle size={15} /> This period overlaps payroll run #{preview.overlapping_run.id}. Open it from Payroll History below.</span>
                </div>
            ) : null}

            {!isProcessed && (preview.warnings || []).map((warning) => (
                <p key={warning} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {warning}
                </p>
            ))}

            {!isProcessed && !preview.employee_count ? <p className="text-sm text-red-600">No eligible employees use this payment frequency for the selected period.</p> : null}
        </div>
    );
}

function PreviewMetric({ label, value, warning = false }) {
    return (
        <div className={`rounded-lg px-3 py-2 ring-1 ${warning ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-white text-slate-600 ring-slate-200"}`}>
            <span className="text-slate-500">{label}</span>
            <strong className="ml-2 text-slate-800">{value}</strong>
        </div>
    );
}
