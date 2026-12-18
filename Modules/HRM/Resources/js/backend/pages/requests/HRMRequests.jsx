import { Check, ClipboardEdit, HandCoins, Inbox, Paperclip, Plus, Undo2, UmbrellaOff, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import Avatar from "@backend/components/common/Avatar";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDateTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { Card, EmptyState, PageHeader } from "../../components/PageChrome";
import { ATTENDANCE_STATUSES, hrmService, leaveStatusLabel, leaveStatusStyle, REQUEST_TYPES } from "../../services/hrmService";

const CORRECTION_STATUS_VALUES = new Set(["present", "absent", "late", "half_day", "wfh", "leave", "holiday"]);

export default function HRMRequests() {
    const { user } = useAuth();
    const can = useCan();
    const [searchParams, setSearchParams] = useSearchParams();
    const [type, setType] = useState(() => getRequestType(searchParams.get("type")));
    const [status, setStatus] = useState(() => getRequestStatus(searchParams.get("status")));
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [leaveTypes, setLeaveTypes] = useState([]);

    const load = (nextPage = page, nextType = type, nextStatus = status) => {
        setLoading(true);
        hrmService.requests.list({ type: nextType || undefined, status: nextStatus || undefined, page: nextPage, per_page: 15 })
            .then((response) => {
                setRows(response.data?.data || []);
                setMeta({ current_page: response.data?.current_page || 1, last_page: response.data?.last_page || 1, total: response.data?.total || 0 });
                setPage(response.data?.current_page || 1);
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load requests"))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(page); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        hrmService.leaveTypes.list().then((r) => setLeaveTypes(r.data?.data || [])).catch(() => {});
    }, []);

    const changeType = (value) => {
        setType(value);
        updateSearchParam(setSearchParams, "type", value);
        if (page === 1) load(1, value, status);
        else setPage(1);
    };

    const changeStatus = (value) => {
        setStatus(value);
        updateSearchParam(setSearchParams, "status", value === "pending" ? "" : value);
        if (page === 1) load(1, type, value);
        else setPage(1);
    };

    const respond = (row, action) => {
        openFormModal({
            mode: "create",
            title: action === "approve" ? `Approve ${row.title}` : `Reject ${row.title}`,
            buttonName: action === "approve" ? "Approve" : "Reject",
            maxWidth: "sm:max-w-md",
            initialData: { comment: "" },
            fields: [{ name: "comment", label: "Comment (optional)", type: "textarea" }],
            onSubmit: async ({ inputValues }) => {
                try {
                    const response = row.type === "leave"
                        ? (action === "approve"
                            ? await hrmService.leaveRequests.approve(row.id, inputValues.comment)
                            : await hrmService.leaveRequests.reject(row.id, inputValues.comment))
                        : (action === "approve"
                            ? await hrmService.requests.approve(row.type, row.id, inputValues.comment)
                            : await hrmService.requests.reject(row.type, row.id, inputValues.comment));
                    toastNotify.success(response.data?.message || "Saved.");
                    load(page);
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Action failed");
                    throw error;
                }
            },
        });
    };

    const canDecide = (row) => {
        if (row.type !== "leave") return can("hrm-requests-approve");
        if (user?.is_super_admin) return true;

        const isManagerStage = row.status === "pending" && row.requires_manager_step;

        return isManagerStage
            ? Number(row.manager_id) === Number(user?.id)
            : can("hrm-leave-approve");
    };

    const canCancelLeave = (row) => {
        if (row.type !== "leave" || !["pending", "manager_approved", "approved"].includes(row.status)) return false;
        if (user?.is_super_admin || can("hrm-leave-approve")) return true;
        return ["pending", "manager_approved"].includes(row.status)
            && Number(row.employee?.user_id) === Number(user?.id);
    };

    const cancelLeave = (row) => {
        const isApproved = row.status === "approved";
        openFormModal({
            mode: "create",
            title: isApproved ? `Cancel ${row.title}` : `Withdraw ${row.title}`,
            buttonName: isApproved ? "Confirm Cancellation" : "Withdraw Request",
            maxWidth: "sm:max-w-md",
            initialData: { reason: "" },
            fields: [{
                name: "reason",
                label: isApproved ? "Cancellation Reason" : "Withdrawal Reason",
                type: "textarea",
                required: true,
                helperText: isApproved ? "Leave balance and linked attendance will be restored." : "The request will be removed from the approval queue.",
            }],
            onSubmit: async ({ inputValues }) => {
                try {
                    const response = await hrmService.leaveRequests.cancel(row.id, inputValues.reason);
                    toastNotify.success(response.data?.message || "Leave request updated.");
                    load(page);
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Unable to update leave request");
                    throw error;
                }
            },
        });
    };

    const openNewLeaveRequest = () => {
        openFormModal({
            mode: "create",
            title: "New Leave Request",
            buttonName: "Submit",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: { employee_id: "", leave_type_id: "", start_date: "", end_date: "", duration: "full_day", half_day_period: "first_half", reason: "" },
            fields: [
                employeeSearchField({ colSpan: 2 }),
                { name: "leave_type_id", label: "Leave Type", type: "select", required: true, options: [{ value: "", label: "Select leave type" }, ...leaveTypes.filter((t) => t.is_active).map((t) => ({ value: t.id, label: t.name }))] },
                { name: "start_date", endName: "end_date", label: "Leave Dates", type: "date-range", required: true, colSpan: 2 },
                { name: "duration", label: "Leave Duration", type: "select", required: true, options: [{ value: "full_day", label: "Full Day" }, { value: "half_day", label: "Half Day" }] },
                { name: "half_day_period", label: "Half-Day Session", type: "select", options: [{ value: "first_half", label: "First Half" }, { value: "second_half", label: "Second Half" }], helperText: "Used only for a half-day request." },
                { name: "reason", label: "Reason", type: "textarea", colSpan: 2 },
                { name: "attachment", label: "Attachment", type: "file", accept: ".pdf,.jpg,.jpeg,.png", colSpan: 2 },
            ],
            onSubmit: async ({ inputValues }) => {
                if (!inputValues.employee_id) {
                    toastNotify.error("Please select an employee.");
                    throw new Error("employee_id required");
                }
                if (!inputValues.leave_type_id) {
                    toastNotify.error("Please select a leave type.");
                    throw new Error("leave_type_id required");
                }

                const formData = new FormData();
                formData.append("leave_type_id", inputValues.leave_type_id);
                formData.append("start_date", inputValues.start_date);
                formData.append("end_date", inputValues.end_date);
                const isHalfDay = inputValues.duration === "half_day";
                formData.append("half_day", isHalfDay ? "1" : "0");
                if (isHalfDay) formData.append("half_day_period", inputValues.half_day_period || "first_half");
                if (inputValues.reason) formData.append("reason", inputValues.reason);
                if (inputValues.attachment instanceof File) formData.append("attachment", inputValues.attachment);

                try {
                    const response = await hrmService.leaveRequests.create(inputValues.employee_id, formData);
                    toastNotify.success(response.data?.message || "Leave request submitted.");
                    load(1);
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Submission failed");
                    throw error;
                }
            },
        });
    };

    const openNewCorrectionRequest = () => {
        openFormModal({
            mode: "create",
            title: "New Attendance Correction Request",
            buttonName: "Submit",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: { employee_id: "", date: getAdminDateInputValue(), requested_check_in: "", requested_check_out: "", requested_status: "", reason: "" },
            fields: [
                employeeSearchField({ colSpan: 2 }),
                { name: "date", label: "Date", type: "date", required: true },
                { name: "requested_status", label: "Requested Status", type: "select", options: [{ value: "", label: "No change" }, ...ATTENDANCE_STATUSES.filter((status) => CORRECTION_STATUS_VALUES.has(status.value))] },
                { name: "requested_check_in", label: "Requested Check In", type: "datetime-local" },
                { name: "requested_check_out", label: "Requested Check Out", type: "datetime-local" },
                { name: "reason", label: "Reason", type: "textarea", required: true, colSpan: 2 },
                { name: "attachment", label: "Attachment", type: "file", accept: ".pdf,.jpg,.jpeg,.png", colSpan: 2 },
            ],
            onSubmit: async ({ inputValues }) => {
                if (!inputValues.employee_id) {
                    toastNotify.error("Please select an employee.");
                    throw new Error("employee_id required");
                }
                if (!inputValues.requested_status && !inputValues.requested_check_in && !inputValues.requested_check_out) {
                    toastNotify.error("Choose a status, check-in, or check-out change.");
                    throw new Error("correction change required");
                }
                if (inputValues.requested_check_in && inputValues.requested_check_out
                    && new Date(inputValues.requested_check_out) < new Date(inputValues.requested_check_in)) {
                    toastNotify.error("Requested check-out must be after check-in.");
                    throw new Error("invalid correction time range");
                }

                const formData = new FormData();
                formData.append("date", inputValues.date);
                if (inputValues.requested_status) formData.append("requested_status", inputValues.requested_status);
                if (inputValues.requested_check_in) formData.append("requested_check_in", inputValues.requested_check_in);
                if (inputValues.requested_check_out) formData.append("requested_check_out", inputValues.requested_check_out);
                formData.append("reason", inputValues.reason);
                if (inputValues.attachment instanceof File) formData.append("attachment", inputValues.attachment);

                try {
                    const response = await hrmService.attendanceCorrections.create(inputValues.employee_id, formData);
                    toastNotify.success(response.data?.message || "Request submitted.");
                    load(1);
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Submission failed");
                    throw error;
                }
            },
        });
    };

    const openNewAdvanceRequest = () => {
        openFormModal({
            mode: "create",
            title: "Request Salary Advance",
            buttonName: "Submit",
            maxWidth: "sm:max-w-md",
            initialData: { employee_id: "", amount: "", reason: "" },
            fields: [
                employeeSearchField(),
                { name: "amount", label: "Amount", type: "number", required: true },
                { name: "reason", label: "Reason", type: "textarea" },
            ],
            onSubmit: async ({ inputValues }) => {
                if (!inputValues.employee_id) {
                    toastNotify.error("Please select an employee.");
                    throw new Error("employee_id required");
                }

                try {
                    const response = await hrmService.salaryAdvances.create(inputValues.employee_id, {
                        amount: Number(inputValues.amount), reason: inputValues.reason || null,
                    });
                    toastNotify.success(response.data?.message || "Requested.");
                    load(1);
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Submission failed");
                    throw error;
                }
            },
        });
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Requests & Approvals"
                description="All employee requests — leave, attendance corrections, and salary advances — in one inbox."
                actions={(can("hrm-leave") || can("hrm-attendance") || can("hrm-payroll")) &&
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button type="button" size="sm" className="gap-1"><Plus size={14} /> New Request</Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {can("hrm-leave") && <DropdownMenuItem onSelect={openNewLeaveRequest} className="gap-2"><UmbrellaOff size={14} className="text-purple-600" /> Leave Request</DropdownMenuItem>}
                            {can("hrm-attendance") && <DropdownMenuItem onSelect={openNewCorrectionRequest} className="gap-2"><ClipboardEdit size={14} className="text-cyan-600" /> Attendance Correction</DropdownMenuItem>}
                            {can("hrm-payroll") && <DropdownMenuItem onSelect={openNewAdvanceRequest} className="gap-2"><HandCoins size={14} className="text-amber-600" /> Salary Advance</DropdownMenuItem>}
                        </DropdownMenuContent>
                    </DropdownMenu>
                }
            />

            <Card className="p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                        {[{ value: "", label: "All Types" }, ...REQUEST_TYPES].map((item) => (
                            <button key={item.value || "all"} type="button" onClick={() => changeType(item.value)} className={`rounded-full px-3 py-1 text-xs font-medium transition ${type === item.value ? "bg-cPrimary600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                                {item.label}
                            </button>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {[["pending", "Pending"], ["manager_approved", "Awaiting HR"], ["approved", "Approved"], ["rejected", "Rejected"], ["cancelled", "Cancelled"], ["withdrawn", "Withdrawn"], ["", "All"]].map(([value, label]) => (
                            <button key={value || "allstatus"} type="button" onClick={() => changeStatus(value)} className={`rounded-full px-3 py-1 text-xs font-medium transition ${status === value ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200">
                    {loading ? (
                        <p className="p-6 text-center text-sm text-slate-400">Loading...</p>
                    ) : rows.length ? (
                        <div className="divide-y divide-slate-100">
                            {rows.map((row) => (
                                <div key={`${row.type}-${row.id}`} className="flex flex-col gap-3 p-4 text-sm transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-start gap-3">
                                        <Avatar name={row.employee?.name} size="sm" />
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">{REQUEST_TYPES.find((t) => t.value === row.type)?.label}</span>
                                                <span className="font-semibold text-slate-800">{row.employee?.name}</span>
                                                <span className="text-xs text-slate-400">({row.employee?.employee_number})</span>
                                            </div>
                                            <div className="mt-0.5 text-xs text-slate-500">{row.title} · {row.summary}</div>
                                            {row.type === "attendance_correction" && (row.requested_check_in || row.requested_check_out) ? (
                                                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-cyan-700">
                                                    {row.requested_check_in ? <span>Check In → {formatCorrectionTime(row.requested_check_in)}</span> : null}
                                                    {row.requested_check_out ? <span>Check Out → {formatCorrectionTime(row.requested_check_out)}</span> : null}
                                                </div>
                                            ) : null}
                                            {row.stage && <div className="mt-1 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">{row.stage}</div>}
                                            {row.reason && <div className="mt-1 text-xs text-slate-500">{row.reason}</div>}
                                            {row.attachment_url && (
                                                <a href={row.attachment_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-cPrimary600 hover:underline">
                                                    <Paperclip size={12} /> View attachment
                                                </a>
                                            )}
                                            {row.comment && <div className="mt-1 text-xs italic text-slate-400">"{row.comment}" — {row.approver?.name}</div>}
                                            {row.cancellation_reason && <div className="mt-1 text-xs italic text-slate-500">Reason: {row.cancellation_reason}{row.cancelled_by?.name ? ` — ${row.cancelled_by.name}` : ""}</div>}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 pl-13 sm:pl-0">
                                        <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${leaveStatusStyle(row.status === "deducted" ? "approved" : row.status)}`}>{row.type === "leave" ? leaveStatusLabel(row.status) : row.status.replace(/_/g, " ")}</span>
                                        {["pending", "manager_approved"].includes(row.status) && canDecide(row) && (
                                            <>
                                                <Button type="button" size="sm" variant="outline" className="gap-1 text-emerald-600" onClick={() => respond(row, "approve")}><Check size={13} /> {row.status === "manager_approved" ? "Approve (HR)" : "Approve"}</Button>
                                                <Button type="button" size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => respond(row, "reject")}><X size={13} /> Reject</Button>
                                            </>
                                        )}
                                        {canCancelLeave(row) && (
                                            <Button type="button" size="sm" variant="outline" className="gap-1 text-slate-600" onClick={() => cancelLeave(row)}>
                                                <Undo2 size={13} /> {row.status === "approved" ? "Cancel Leave" : "Withdraw"}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState icon={Inbox} title="No requests found" description="Leave, attendance correction, and salary advance requests will show up here." />
                    )}
                </div>

                <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} />
            </Card>
        </div>
    );
}

function employeeSearchField(overrides = {}) {
    return {
        name: "employee_id",
        label: "Employee",
        type: "async-searchable-select",
        endpoint: "/hrm/employees",
        params: { statuses: ["active", "probation", "on_notice"], per_page: 20 },
        valueKey: "id",
        labelKey: "name",
        descriptionKey: "employee_number",
        required: true,
        placeholder: "Search and select employee",
        searchPlaceholder: "Search name, employee ID, phone, or email...",
        emptyMessage: "No current employees found.",
        ...overrides,
    };
}

function formatCorrectionTime(value) {
    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "-"
        : formatDateTime(date);
}

function getRequestType(value) {
    return REQUEST_TYPES.some((type) => type.value === value) ? value : "";
}

function getRequestStatus(value) {
    return ["pending", "manager_approved", "approved", "rejected", "cancelled", "withdrawn", ""].includes(value) ? (value || "pending") : "pending";
}

function updateSearchParam(setSearchParams, key, value) {
    setSearchParams((currentParams) => {
        const nextParams = new URLSearchParams(currentParams);
        if (value) nextParams.set(key, value);
        else nextParams.delete(key);
        return nextParams;
    }, { replace: true });
}
