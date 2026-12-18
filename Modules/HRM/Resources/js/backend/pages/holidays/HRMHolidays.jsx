import { CalendarDays, Edit3, PartyPopper, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate, formatDateTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState, PageHeader } from "../../components/PageChrome";
import { hrmService, MONTH_NAMES } from "../../services/hrmService";

function weekdayLabel(dateStr) {
    return formatDateTime(dateStr, "D", "date");
}

function isMultiDay(holiday) {
    return holiday.end_date && holiday.end_date !== holiday.date;
}

function formatDateOrRange(holiday) {
    if (!isMultiDay(holiday)) {
        return formatDate(holiday.date);
    }
    return `${formatDate(holiday.date)} – ${formatDate(holiday.end_date)}`;
}

function dayCount(holiday) {
    if (!isMultiDay(holiday)) return 1;
    const start = new Date(`${holiday.date}T00:00:00`);
    const end = new Date(`${holiday.end_date}T00:00:00`);
    return Math.round((end - start) / 86_400_000) + 1;
}

export default function HRMHolidays() {
    const can = useCan();
    const canManage = can("hrm-holidays-manage") || can("hrm-leave-approve");
    const [searchParams, setSearchParams] = useSearchParams();
    const [year, setYear] = useState(new Date().getFullYear());
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [holidays, setHolidays] = useState([]);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [branchesLoaded, setBranchesLoaded] = useState(false);
    const createOpenedRef = useRef(false);
    const confirmModal = useConfirmAlertModalHook();

    const load = () => {
        setLoading(true);
        hrmService.holidays.list({ year })
            .then((r) => setHolidays((r.data?.data || []).map((h) => ({
                ...h,
                date: getAdminDateInputValue(h.date),
                end_date: getAdminDateInputValue(h.end_date || h.date),
            }))))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, [year]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        hrmService.branches.list()
            .then((r) => setBranches(r.data?.data || []))
            .catch(() => {})
            .finally(() => setBranchesLoaded(true));
    }, []);

    const countsByMonth = useMemo(() => {
        const counts = Array(12).fill(0);
        holidays.forEach((h) => { counts[new Date(`${h.date}T00:00:00`).getMonth()] += 1; });
        return counts;
    }, [holidays]);

    const monthHolidays = useMemo(
        () => holidays.filter((h) => new Date(`${h.date}T00:00:00`).getMonth() + 1 === month).sort((a, b) => a.date.localeCompare(b.date)),
        [holidays, month],
    );

    const openModal = (holiday = null) => {
        openFormModal({
            mode: holiday ? "edit" : "create",
            title: holiday ? "Edit Holiday" : "Add Holiday",
            buttonName: holiday ? "Save" : "Create",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: holiday ? {
                name: holiday.name, date: holiday.date, end_date: holiday.end_date || holiday.date, branch_id: holiday.branch_id || "",
                is_optional: holiday.is_optional ? [true] : [], is_recurring: holiday.is_recurring ? [true] : [],
            } : { name: "", date: "", end_date: "", branch_id: "", is_optional: [], is_recurring: [] },
            fields: [
                { name: "name", label: "Holiday Name", type: "text", required: true, colSpan: 2 },
                { name: "date", endName: "end_date", label: "Date(s)", type: "date-range", required: true, colSpan: 2 },
                { name: "branch_id", label: "Branch (optional)", type: "select", options: [{ value: "", label: "All branches" }, ...branches.map((b) => ({ value: b.id, label: b.name }))] },
                { name: "is_optional", label: "Optional Holiday", type: "checkbox", options: [{ value: true, label: "Employees may choose to work this day" }], colSpan: 2 },
                { name: "is_recurring", label: "Recurring Annually", type: "checkbox", options: [{ value: true, label: "Repeats every year on this date" }], colSpan: 2 },
            ],
            onSubmit: async ({ inputValues }) => {
                const payload = {
                    name: inputValues.name,
                    date: inputValues.date,
                    end_date: inputValues.end_date || inputValues.date,
                    branch_id: inputValues.branch_id || null,
                    is_optional: Array.isArray(inputValues.is_optional) && inputValues.is_optional.length > 0,
                    is_recurring: Array.isArray(inputValues.is_recurring) && inputValues.is_recurring.length > 0,
                };

                try {
                    const response = holiday ? await hrmService.holidays.update(holiday.id, payload) : await hrmService.holidays.create(payload);
                    toastNotify.success(response.data?.message || "Saved.");
                    load();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Save failed");
                    throw error;
                }
            },
        });
    };

    useEffect(() => {
        if (searchParams.get("action") !== "create" || !branchesLoaded || !canManage || createOpenedRef.current) return;

        createOpenedRef.current = true;
        openModal();
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("action");
            return next;
        }, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [branchesLoaded, canManage, searchParams]);

    const remove = async (holiday) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Holiday", message: `Delete "${holiday.name}"? This removes one entry only.`, type: "danger", confirmText: "Yes, Delete", cancelText: "Cancel",
        });
        if (!confirmed) return;

        try {
            await hrmService.holidays.destroy(holiday.id);
            toastNotify.success("Holiday deleted.");
            load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Delete failed");
        }
        confirmModal.handleAlertClose();
    };

    return (
        <div className="space-y-5">
            <PageHeader title="Holidays" description="Manage the company holiday calendar." />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 px-5 py-4 text-white shadow-sm">
                <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-sm">
                        Year
                        <select className="h-9 rounded-md border border-white/20 bg-white/10 px-3 text-sm text-white" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                            {[year - 1, year, year + 1].map((y) => <option key={y} value={y} className="text-slate-900">{y}</option>)}
                        </select>
                    </label>
                    <span className="hidden h-5 w-px bg-white/20 sm:block" />
                    <span className="text-sm text-white/80">{holidays.length} holiday{holidays.length === 1 ? "" : "s"} in {year}</span>
                </div>
                {canManage ? <Button type="button" size="sm" className="gap-1 bg-emerald-500 text-white hover:bg-emerald-600" onClick={() => openModal()}><Plus size={14} /> Add holiday</Button> : null}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><CalendarDays size={18} /></span>
                    <div>
                        <h2 className="font-semibold text-slate-900">Holiday calendar</h2>
                        <p className="text-xs text-slate-500">Switch month to see dates. Delete removes one entry only.</p>
                    </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[180px_1fr]">
                    <div className="flex gap-1.5 overflow-x-auto lg:flex-col lg:overflow-visible">
                        {MONTH_NAMES.map((name, idx) => (
                            <button
                                key={name}
                                type="button"
                                onClick={() => setMonth(idx + 1)}
                                className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${month === idx + 1 ? "bg-rose-600 text-white" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
                            >
                                {name}
                                <span className={`rounded-full px-1.5 py-0.5 text-[11px] ${month === idx + 1 ? "bg-white/20" : "bg-white text-slate-500"}`}>{countsByMonth[idx]}</span>
                            </button>
                        ))}
                    </div>

                    <div className="overflow-hidden rounded-xl border border-slate-200">
                        {loading ? (
                            <p className="p-6 text-center text-sm text-slate-400">Loading...</p>
                        ) : monthHolidays.length ? (
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                                    <tr>
                                        <th className="px-4 py-2.5">#</th>
                                        <th className="px-4 py-2.5">Date</th>
                                        <th className="px-4 py-2.5">Occasion</th>
                                        <th className="px-4 py-2.5">Day</th>
                                        <th className="px-4 py-2.5 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {monthHolidays.map((holiday, idx) => (
                                        <tr key={holiday.id} className="hover:bg-slate-50">
                                            <td className="px-4 py-3 text-slate-400">{idx + 1}</td>
                                            <td className="px-4 py-3 font-medium text-slate-800">
                                                {formatDateOrRange(holiday)}
                                                {isMultiDay(holiday) && <span className="ml-1.5 rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700">{dayCount(holiday)} days</span>}
                                            </td>
                                            <td className="px-4 py-3 text-slate-700">
                                                {holiday.name}
                                                {holiday.is_optional && <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">Optional</span>}
                                                {holiday.is_recurring && <span className="ml-1.5 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">Recurring</span>}
                                            </td>
                                            <td className="px-4 py-3"><span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{weekdayLabel(holiday.date)}</span></td>
                                            <td className="px-4 py-3">
                                                {canManage ? (
                                                    <div className="flex justify-end gap-1">
                                                        <button type="button" title="Edit" onClick={() => openModal(holiday)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cPrimary600"><Edit3 size={14} /></button>
                                                        <button type="button" title="Delete" onClick={() => remove(holiday)} className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100"><Trash2 size={14} /></button>
                                                    </div>
                                                ) : null}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <EmptyState icon={PartyPopper} title={`No holidays in ${MONTH_NAMES[month - 1]} ${year}`} description="Holidays added for this month will appear here." />
                        )}
                    </div>
                </div>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}
