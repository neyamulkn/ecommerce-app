import { CalendarRange, Plus, Wallet } from "lucide-react";
import { useState } from "react";

import { Button } from "@backend/components/ui/button";
import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../services/hrmService";
import BalancesTab from "./components/BalancesTab";
import LeaveCalendarGrid from "./components/LeaveCalendarGrid";

const TABS = [
    { value: "calendar", label: "Leave Calendar", icon: CalendarRange },
    { value: "balances", label: "Leave Balances", icon: Wallet },
];

export default function HRMLeave() {
    const [activeTab, setActiveTab] = useState("calendar");
    const [leaveTypes, setLeaveTypes] = useState([]);
    const [refreshKey, setRefreshKey] = useState(0);

    const ensureLeaveTypes = async () => {
        if (leaveTypes.length) return leaveTypes;

        const response = await hrmService.leaveTypes.list();
        const freshLeaveTypes = response.data?.data || [];
        setLeaveTypes(freshLeaveTypes);
        return freshLeaveTypes;
    };

    const openAddLeaveApplication = async () => {
        const currentLeaveTypes = await ensureLeaveTypes();

        openFormModal({
            mode: "create",
            title: "New Leave Request",
            buttonName: "Submit Request",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: { employee_id: "", leave_type_id: "", start_date: "", end_date: "", duration: "full_day", half_day_period: "first_half", reason: "" },
            fields: [
                employeeSearchField({ colSpan: 2 }),
                { name: "leave_type_id", label: "Leave Type", type: "select", required: true, colSpan: 2, options: [{ value: "", label: "Select leave type" }, ...currentLeaveTypes.filter((t) => t.is_active).map((t) => ({ value: t.id, label: t.name }))] },
                { name: "start_date", endName: "end_date", label: "Leave Dates", type: "date-range", required: true, colSpan: 2 },
                { name: "duration", label: "Leave Duration", type: "select", required: true, options: [{ value: "full_day", label: "Full Day" }, { value: "half_day", label: "Half Day" }] },
                { name: "half_day_period", label: "Half-Day Session", type: "select", options: [{ value: "first_half", label: "First Half" }, { value: "second_half", label: "Second Half" }], helperText: "Used only when Leave Duration is Half Day." },
                { name: "reason", label: "Reason", type: "textarea", placeholder: "Enter reason for leave", colSpan: 2 },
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
                    setRefreshKey((k) => k + 1);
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
            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

             <div>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">Leave Management</h1>
                <p className="mt-1 text-sm text-slate-500">Plan team availability and manage employee leave balances. Approvals are handled from Requests.</p>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" className="gap-1" onClick={openAddLeaveApplication}><Plus size={14} /> New Leave Request</Button>
            </div>
            </header>
            <TabsPage
                tabs={TABS}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                urlParam="tab"
                contentClassName="rounded-2xl"
            >
                <TabsContent value="calendar"><LeaveCalendarGrid key={refreshKey} /></TabsContent>
                <TabsContent value="balances"><BalancesTab /></TabsContent>
            </TabsPage>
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
