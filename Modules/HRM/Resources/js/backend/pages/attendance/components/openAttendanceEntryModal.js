import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate, getAdminDateInputValue, getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { ATTENDANCE_STATUSES, hrmService } from "../../../services/hrmService";

const EDITABLE_STATUSES = ATTENDANCE_STATUSES.filter((status) => status.value !== "not_marked");
const TIME_TRACKING_STATUSES = ["present", "late", "half_day", "wfh"];

export default function openAttendanceEntryModal({
    employee = null,
    date = "",
    details = null,
    requireReason = false,
    onSaved,
} = {}) {
    const isEditing = Boolean(details);
    const reasonRequired = isEditing || requireReason;
    const employeeName = employee?.name;

    openFormModal({
        mode: isEditing ? "edit" : "create",
        title: isEditing ? "Edit Attendance" : "Add Attendance",
        description: employeeName && date ? `${employeeName} \u00B7 ${formatDisplayDate(date)}` : "Record attendance manually with the correct date and time.",
        buttonName: isEditing ? "Save Changes" : "Save Attendance",
        maxWidth: "sm:max-w-lg",
        formColumns: 2,
        initialData: {
            employee_id: employee?.id || "",
            date: date || getToday(),
            status: details?.status || "present",
            check_in: normalizeTime(details?.check_in),
            check_out: normalizeTime(details?.check_out),
            reason: "",
        },
        fields: [
            ...(!employee ? [{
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
                minSearchLength: 0,
                colSpan: 2,
            }] : []),
            ...(!date ? [{ name: "date", label: "Attendance Date", type: "date", required: true,  }] : []),
            { name: "status", label: "Attendance Status", type: "select", required: true, options: EDITABLE_STATUSES },
            { name: "check_in", label: "Check In", type: "time" },
            { name: "check_out", label: "Check Out", type: "time" },
            {
                name: "reason",
                label: isEditing ? "Change Reason" : (requireReason ? "Reason" : "Notes"),
                type: "textarea",
                required: reasonRequired,
                placeholder: reasonRequired ? "Explain why this attendance is being added or changed" : "Optional attendance note",
                colSpan: 2,
            },
        ],
        onSubmit: async ({ inputValues }) => {
            if (!employee && !inputValues.employee_id) {
                toastNotify.error("Please select an employee.");
                throw new Error("employee_id required");
            }

            const attendanceDate = date || inputValues.date;
            const tracksTime = TIME_TRACKING_STATUSES.includes(inputValues.status);

            if (tracksTime && inputValues.check_out && !inputValues.check_in) {
                toastNotify.error("Check-in time is required when check-out time is provided.");
                throw new Error("Check-in time is required.");
            }

            const payload = {
                employee_id: employee?.id || inputValues.employee_id,
                date: attendanceDate,
                status: inputValues.status,
                check_in: tracksTime && inputValues.check_in ? `${attendanceDate} ${inputValues.check_in}` : null,
                check_out: tracksTime && inputValues.check_out ? combineCheckOutDateTime(attendanceDate, inputValues.check_in, inputValues.check_out) : null,
                notes: inputValues.reason || null,
            };

            try {
                const response = await hrmService.attendance.markManual(payload);
                toastNotify.success(response.data?.message || "Attendance saved.");
                await onSaved?.();
                return response;
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Failed to save attendance");
                throw error;
            }
        },
    });
}

function normalizeTime(value) {
    if (!value) return "";
    if (/^\d{2}:\d{2}/.test(value)) return value.slice(0, 5);

    return getDateTimeInputValue(value).slice(11, 16);
}

function getToday() {
    return getAdminDateInputValue();
}

function formatDisplayDate(value) {
    return formatDate(value);
}

function combineCheckOutDateTime(date, checkIn, checkOut) {
    const checkoutDate = checkIn && checkOut < checkIn ? addDays(date, 1) : date;
    return `${checkoutDate} ${checkOut}`;
}

function addDays(value, days) {
    const date = new Date(`${value}T00:00:00`);
    date.setDate(date.getDate() + days);
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}
