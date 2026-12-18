import { Check, ClipboardEdit, Paperclip, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { formatTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState, IconChip } from "../../../components/PageChrome";
import { ATTENDANCE_STATUSES, hrmService } from "../../../services/hrmService";

export default function CorrectionsTab() {
    const can = useCan();
    const [status, setStatus] = useState("pending");
    const [corrections, setCorrections] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1 });
    const [loading, setLoading] = useState(true);
    const [employees, setEmployees] = useState([]);

    const load = (page = 1) => {
        setLoading(true);
        hrmService.attendanceCorrections.list({ status: status || undefined, page })
            .then((response) => {
                setCorrections(response.data?.data || []);
                setMeta({ current_page: response.data?.current_page || 1, last_page: response.data?.last_page || 1 });
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load corrections"))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(1); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        hrmService.employees.list({ per_page: 100 }).then((r) => setEmployees(r.data?.data || [])).catch(() => {});
    }, []);

    const respond = async (correction, action) => {
        openFormModal({
            mode: "create",
            title: action === "approve" ? "Approve Correction" : "Reject Correction",
            buttonName: action === "approve" ? "Approve" : "Reject",
            maxWidth: "sm:max-w-md",
            initialData: { comment: "" },
            fields: [{ name: "comment", label: "Comment (optional)", type: "textarea" }],
            onSubmit: async ({ inputValues }) => {
                try {
                    const response = action === "approve"
                        ? await hrmService.attendanceCorrections.approve(correction.id, inputValues.comment)
                        : await hrmService.attendanceCorrections.reject(correction.id, inputValues.comment);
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

    const openNewRequest = () => {
        openFormModal({
            mode: "create",
            title: "New Attendance Correction Request",
            buttonName: "Submit",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: { employee_id: "", date: getAdminDateInputValue(), requested_check_in: "", requested_check_out: "", requested_status: "", reason: "" },
            fields: [
                { name: "employee_id", label: "Employee", type: "select", required: true, colSpan: 2, options: [{ value: "", label: "Select employee" }, ...employees.map((e) => ({ value: e.id, label: e.name }))] },
                { name: "date", label: "Date", type: "date", required: true },
                { name: "requested_status", label: "Requested Status", type: "select", options: [{ value: "", label: "No change" }, ...ATTENDANCE_STATUSES.filter((s) => s.value !== "not_marked")] },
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

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                    {["pending", "approved", "rejected", ""].map((value) => (
                        <button key={value || "all"} type="button" onClick={() => setStatus(value)} className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${status === value ? "bg-cPrimary600 text-white" : "bg-slate-100 text-slate-600"}`}>
                            {value || "All"}
                        </button>
                    ))}
                </div>
                <Button type="button" size="sm" className="gap-1" onClick={openNewRequest}><Plus size={14} /> New Request</Button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {loading ? (
                    <p className="p-6 text-center text-sm text-slate-400">Loading...</p>
                ) : corrections.length ? (
                    <div className="divide-y divide-slate-100">
                        {corrections.map((correction) => (
                            <div key={correction.id} className="flex flex-col gap-3 p-4 text-sm transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-start gap-3">
                                    <IconChip icon={ClipboardEdit} tone="bg-cyan-50 text-cyan-600" iconSize={17} />
                                    <div>
                                        <div className="font-semibold text-slate-800">{correction.employee?.name} <span className="text-xs font-normal text-slate-400">({correction.employee?.employee_number})</span></div>
                                        <div className="text-xs text-slate-500">
                                            {formatDate(correction.date)} · {correction.requested_status ? `Status → ${correction.requested_status}` : ""}
                                            {correction.requested_check_in && ` · In ${formatTime(correction.requested_check_in)}`}
                                            {correction.requested_check_out && ` · Out ${formatTime(correction.requested_check_out)}`}
                                        </div>
                                        <div className="mt-1 text-xs text-slate-500">{correction.reason}</div>
                                        {correction.attachment_url && (
                                            <a href={correction.attachment_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-cPrimary600 hover:underline">
                                                <Paperclip size={12} /> View attachment
                                            </a>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 pl-13 sm:pl-0">
                                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium capitalize ${correction.status === "approved" ? "bg-emerald-50 text-emerald-700" : correction.status === "rejected" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>{correction.status}</span>
                                    {correction.status === "pending" && can("hrm-attendance-approve") && (
                                        <>
                                            <Button type="button" size="sm" variant="outline" className="gap-1 text-emerald-600" onClick={() => respond(correction, "approve")}><Check size={13} /> Approve</Button>
                                            <Button type="button" size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => respond(correction, "reject")}><X size={13} /> Reject</Button>
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <EmptyState icon={ClipboardEdit} title="No correction requests found" description="Requests for missed check-ins, wrong attendance, or checkout corrections will show up here." />
                )}
            </div>
        </div>
    );
}
