import { Check, ClipboardList, Paperclip, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";

import Avatar from "@backend/components/common/Avatar";
import { useAuth } from "@backend/contexts/AuthContext";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState } from "../../../components/PageChrome";
import { hrmService, leaveStatusLabel, leaveStatusStyle, LEAVE_STATUSES } from "../../../services/hrmService";

export default function RequestsTab() {
    const { user } = useAuth();
    const can = useCan();
    const [status, setStatus] = useState("pending");
    const [requests, setRequests] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1 });
    const [loading, setLoading] = useState(true);
    const [employees, setEmployees] = useState([]);
    const [leaveTypes, setLeaveTypes] = useState([]);

    const load = (page = 1) => {
        setLoading(true);
        hrmService.leaveRequests.list({ status: status || undefined, page })
            .then((response) => {
                setRequests(response.data?.data || []);
                setMeta({ current_page: response.data?.current_page || 1 });
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load leave requests"))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(1); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        hrmService.employees.list({ per_page: 100 }).then((r) => setEmployees(r.data?.data || [])).catch(() => {});
        hrmService.leaveTypes.list().then((r) => setLeaveTypes(r.data?.data || [])).catch(() => {});
    }, []);

    const respond = (leaveRequest, action) => {
        openFormModal({
            mode: "create",
            title: action === "approve" ? "Approve Leave Request" : "Reject Leave Request",
            buttonName: action === "approve" ? "Approve" : "Reject",
            maxWidth: "sm:max-w-md",
            initialData: { comment: "" },
            fields: [{ name: "comment", label: "Comment (optional)", type: "textarea" }],
            onSubmit: async ({ inputValues }) => {
                try {
                    const response = action === "approve"
                        ? await hrmService.leaveRequests.approve(leaveRequest.id, inputValues.comment)
                        : await hrmService.leaveRequests.reject(leaveRequest.id, inputValues.comment);
                    toastNotify.success(response.data?.message || "Saved.");
                    load(meta.current_page);
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Action failed");
                    throw error;
                }
            },
        });
    };

    const canDecide = (leaveRequest) => {
        if (!can("hrm-leave-approve")) return false;
        if (user?.is_super_admin) return true;

        return leaveRequest.status === "pending" && leaveRequest.requires_manager_step
            ? Number(leaveRequest.manager_id) === Number(user?.id)
            : true;
    };

    const openNewRequest = () => {
        openFormModal({
            mode: "create",
            title: "New Leave Request",
            buttonName: "Submit",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: { employee_id: "", leave_type_id: "", start_date: "", end_date: "", half_day: [], reason: "" },
            fields: [
                { name: "employee_id", label: "Employee", type: "select", required: true, colSpan: 2, options: [{ value: "", label: "Select employee" }, ...employees.map((e) => ({ value: e.id, label: e.name }))] },
                { name: "leave_type_id", label: "Leave Type", type: "select", required: true, options: [{ value: "", label: "Select leave type" }, ...leaveTypes.filter((t) => t.is_active).map((t) => ({ value: t.id, label: t.name }))] },
                { name: "start_date", endName: "end_date", label: "Leave Dates", type: "date-range", required: true, colSpan: 2 },
                { name: "half_day", label: "Half Day", type: "checkbox", options: [{ value: true, label: "This is a half-day leave" }] },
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
                formData.append("half_day", Array.isArray(inputValues.half_day) && inputValues.half_day.length > 0 ? "1" : "0");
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

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                    {[...LEAVE_STATUSES.map((s) => s.value), ""].map((value) => (
                        <button key={value || "all"} type="button" onClick={() => setStatus(value)} className={`rounded-full px-3 py-1 text-xs font-medium ${status === value ? "bg-cPrimary600 text-white" : "bg-slate-100 text-slate-600"}`}>
                            {value ? leaveStatusLabel(value) : "All"}
                        </button>
                    ))}
                </div>
                <Button type="button" size="sm" className="gap-1" onClick={openNewRequest}><Plus size={14} /> New Request</Button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {loading ? (
                    <p className="p-6 text-center text-sm text-slate-400">Loading...</p>
                ) : requests.length ? (
                    <div className="divide-y divide-slate-100">
                        {requests.map((request) => (
                            <div key={request.id} className="flex flex-col gap-3 p-4 text-sm transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-start gap-3">
                                    <Avatar name={request.employee?.name} size="sm" />
                                    <div>
                                        <div className="font-semibold text-slate-800">
                                            {request.employee?.name} <span className="text-xs font-normal text-slate-400">({request.employee?.employee_number})</span>
                                        </div>
                                        <div className="text-xs text-slate-500">
                                            {request.leave_type?.name} · {formatDate(request.start_date)} to {formatDate(request.end_date)} · {request.days} day(s){request.half_day ? " (half day)" : ""}
                                        </div>
                                        {request.status === "manager_approved" && (
                                            <div className="mt-1 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                                Approved by manager{request.manager?.name ? ` (${request.manager.name})` : ""} · awaiting HR
                                            </div>
                                        )}
                                        {request.requires_manager_step && request.manager?.name && request.status === "pending" && (
                                            <div className="mt-1 text-[11px] text-slate-400">Manager: {request.manager.name}</div>
                                        )}
                                        {request.reason && <div className="mt-1 text-xs text-slate-500">{request.reason}</div>}
                                        {request.attachment_url && (
                                            <a href={request.attachment_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-cPrimary600 hover:underline">
                                                <Paperclip size={12} /> View attachment
                                            </a>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 pl-13 sm:pl-0">
                                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${leaveStatusStyle(request.status)}`}>{leaveStatusLabel(request.status)}</span>
                                    {["pending", "manager_approved"].includes(request.status) && canDecide(request) && (
                                        <>
                                            <Button type="button" size="sm" variant="outline" className="gap-1 text-emerald-600" onClick={() => respond(request, "approve")}><Check size={13} /> {request.status === "manager_approved" ? "Approve (HR)" : "Approve"}</Button>
                                            <Button type="button" size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => respond(request, "reject")}><X size={13} /> Reject</Button>
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <EmptyState icon={ClipboardList} title="No leave requests found" description="Employee leave requests will show up here for review." />
                )}
            </div>
        </div>
    );
}
