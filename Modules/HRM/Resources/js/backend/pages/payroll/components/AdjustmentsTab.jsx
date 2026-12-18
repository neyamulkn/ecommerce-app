import { Check, HandCoins, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";

import Avatar from "@backend/components/common/Avatar";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState } from "../../../components/PageChrome";
import { hrmService } from "../../../services/hrmService";

const STATUS_STYLES = {
    pending: "bg-amber-50 text-amber-700",
    approved: "bg-blue-50 text-blue-700",
    deducted: "bg-emerald-50 text-emerald-700",
    rejected: "bg-red-50 text-red-700",
};

export default function AdjustmentsTab() {
    const can = useCan();
    const canApprove = can("hrm-payroll-manage") || can("hrm-payroll-approve");
    const currency = getDefaultCurrencyCode();
    const [status, setStatus] = useState("pending");
    const [advances, setAdvances] = useState([]);
    const [loading, setLoading] = useState(true);

    const load = () => {
        setLoading(true);
        hrmService.salaryAdvances.list({ status: status || undefined })
            .then((response) => setAdvances(response.data?.data || []))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load salary advances"))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

    const respond = async (advance, action) => {
        try {
            const response = action === "approve" ? await hrmService.salaryAdvances.approve(advance.id) : await hrmService.salaryAdvances.reject(advance.id);
            toastNotify.success(response.data?.message || "Saved.");
            load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Action failed");
        }
    };

    const openNewRequest = () => {
        openFormModal({
            mode: "create",
            title: "Request Salary Advance",
            buttonName: "Submit",
            maxWidth: "sm:max-w-md",
            initialData: { employee_id: "", amount: "", reason: "" },
            fields: [
                {
                    name: "employee_id", label: "Employee", type: "async-searchable-select", required: true,
                    endpoint: "/hrm/employees", valueKey: "id", labelKey: "name", descriptionKey: "employee_number",
                    params: { per_page: 20 }, placeholder: "Search employee...", searchPlaceholder: "Type a name...",
                },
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
                    load();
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
                    {["pending", "approved", "deducted", "rejected", ""].map((value) => (
                        <button key={value || "all"} type="button" onClick={() => setStatus(value)} className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${status === value ? "bg-cPrimary600 text-white" : "bg-slate-100 text-slate-600"}`}>
                            {value || "All"}
                        </button>
                    ))}
                </div>
                <Button type="button" size="sm" className="gap-1" onClick={openNewRequest}><Plus size={14} /> New Advance Request</Button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {loading ? (
                    <p className="p-6 text-center text-sm text-slate-400">Loading...</p>
                ) : advances.length ? (
                    <div className="divide-y divide-slate-100">
                        {advances.map((advance) => (
                            <div key={advance.id} className="flex items-center justify-between gap-3 p-4 text-sm transition hover:bg-slate-50">
                                <div className="flex items-center gap-3">
                                    <Avatar name={advance.employee?.name} size="sm" />
                                    <div>
                                        <div className="font-semibold text-slate-800">{advance.employee?.name} <span className="text-xs font-normal text-slate-400">({advance.employee?.employee_number})</span></div>
                                        <div className="text-xs text-slate-500">Amount: {money(advance.amount, currency)}{advance.reason ? ` · ${advance.reason}` : ""}</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium capitalize ${STATUS_STYLES[advance.status] || "bg-slate-100 text-slate-500"}`}>{advance.status}</span>
                                    {advance.status === "pending" && canApprove && (
                                        <>
                                            <Button type="button" size="sm" variant="outline" className="gap-1 text-emerald-600" onClick={() => respond(advance, "approve")}><Check size={13} /> Approve</Button>
                                            <Button type="button" size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => respond(advance, "reject")}><X size={13} /> Reject</Button>
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <EmptyState icon={HandCoins} title="No salary advance requests found" description="Employee salary advance requests will appear here for approval." />
                )}
            </div>
        </div>
    );
}
