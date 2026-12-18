import api from "@backend/api/axios";

export const hrmService = {
    dashboard: () => api.get("/hrm/overview"),

    employees: {
        list: (params = {}) => api.get("/hrm/employees", { params }),
        show: (id) => api.get(`/hrm/employees/${id}`),
        create: (formData) => api.post("/hrm/employees", formData, { headers: { "Content-Type": "multipart/form-data" } }),
        update: (id, formData) => api.post(`/hrm/employees/${id}`, formData, { headers: { "Content-Type": "multipart/form-data" } }),
        destroy: (id) => api.delete(`/hrm/employees/${id}`),
        transfer: (id, payload) => api.post(`/hrm/employees/${id}/transfer`, payload),
        resign: (id, payload) => api.post(`/hrm/employees/${id}/resign`, payload),
        terminate: (id, payload) => api.post(`/hrm/employees/${id}/terminate`, payload),
        reactivate: (id) => api.post(`/hrm/employees/${id}/reactivate`),
        exportUrl: (params = {}) => `/api/v1/admin/hrm/employees-export?${new globalThis.URLSearchParams(params).toString()}`,
        exportCsv: (params = {}) => api.get("/hrm/employees-export", { params, responseType: "blob" }),
        importMeta: () => api.get("/hrm/employees-import-meta"),
        importTemplate: (columns = []) => api.get("/hrm/employees-import-template", { params: { format: "xlsx", columns }, responseType: "blob" }),
        importCsv: (formData) => api.post("/hrm/employees-import", formData, { headers: { "Content-Type": "multipart/form-data" } }),

        documents: {
            create: (employeeId, formData) => api.post(`/hrm/employees/${employeeId}/documents`, formData, { headers: { "Content-Type": "multipart/form-data" } }),
            destroy: (employeeId, documentId) => api.delete(`/hrm/employees/${employeeId}/documents/${documentId}`),
        },

        qualifications: {
            create: (employeeId, payload) => api.post(`/hrm/employees/${employeeId}/qualifications`, payload),
            update: (employeeId, qualificationId, payload) => api.put(`/hrm/employees/${employeeId}/qualifications/${qualificationId}`, payload),
            destroy: (employeeId, qualificationId) => api.delete(`/hrm/employees/${employeeId}/qualifications/${qualificationId}`),
        },
    },

    branches: {
        list: () => api.get("/hrm/branches"),
        create: (payload) => api.post("/hrm/branches", payload),
        update: (id, payload) => api.put(`/hrm/branches/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/branches/${id}`),
    },

    departments: {
        list: () => api.get("/hrm/departments"),
        create: (payload) => api.post("/hrm/departments", payload),
        update: (id, payload) => api.put(`/hrm/departments/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/departments/${id}`),
    },

    designations: {
        list: () => api.get("/hrm/designations"),
        create: (payload) => api.post("/hrm/designations", payload),
        update: (id, payload) => api.put(`/hrm/designations/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/designations/${id}`),
    },

    employmentTypes: {
        list: () => api.get("/hrm/employment-types"),
        create: (payload) => api.post("/hrm/employment-types", payload),
        update: (id, payload) => api.put(`/hrm/employment-types/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/employment-types/${id}`),
    },

    salaryGrades: {
        list: () => api.get("/hrm/salary-grades"),
        create: (payload) => api.post("/hrm/salary-grades", payload),
        update: (id, payload) => api.put(`/hrm/salary-grades/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/salary-grades/${id}`),
    },

    shifts: {
        list: () => api.get("/hrm/shifts"),
        create: (payload) => api.post("/hrm/shifts", payload),
        update: (id, payload) => api.put(`/hrm/shifts/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/shifts/${id}`),
        assign: (id, payload) => api.post(`/hrm/shifts/${id}/assign`, payload),
        unassign: (payload) => api.post("/hrm/shifts/unassign", payload),
    },

    attendance: {
        daily: (params = {}) => api.get("/hrm/attendance/daily", { params }),
        monthly: (params = {}) => api.get("/hrm/attendance/monthly", { params }),
        exportMonthly: (params = {}) => api.get("/hrm/attendance/monthly-export", { params, responseType: "blob" }),
        checkIn: (payload) => api.post("/hrm/attendance/check-in", payload),
        checkOut: (payload) => api.post("/hrm/attendance/check-out", payload),
        markManual: (payload) => api.post("/hrm/attendance/manual", payload),
        bulkMark: (payload) => api.post("/hrm/attendance/bulk-mark", payload),
    },

    attendanceCorrections: {
        list: (params = {}) => api.get("/hrm/attendance-corrections", { params }),
        create: (employeeId, formData) => api.post(`/hrm/employees/${employeeId}/attendance-corrections`, formData, { headers: { "Content-Type": "multipart/form-data" } }),
        approve: (id, comment) => api.post(`/hrm/attendance-corrections/${id}/approve`, { comment }),
        reject: (id, comment) => api.post(`/hrm/attendance-corrections/${id}/reject`, { comment }),
    },

    leaveTypes: {
        list: () => api.get("/hrm/leave-types"),
        create: (payload) => api.post("/hrm/leave-types", payload),
        update: (id, payload) => api.put(`/hrm/leave-types/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/leave-types/${id}`),
    },

    leaveRequests: {
        list: (params = {}) => api.get("/hrm/leave-requests", { params }),
        calendar: (params = {}) => api.get("/hrm/leave-requests/calendar", { params }),
        create: (employeeId, formData) => api.post(`/hrm/employees/${employeeId}/leave-requests`, formData, { headers: { "Content-Type": "multipart/form-data" } }),
        approve: (id, comment) => api.post(`/hrm/leave-requests/${id}/approve`, { comment }),
        reject: (id, comment) => api.post(`/hrm/leave-requests/${id}/reject`, { comment }),
        cancel: (id, reason) => api.post(`/hrm/leave-requests/${id}/cancel`, { reason }),
    },

    leaveBalances: {
        list: (params = {}) => api.get("/hrm/leave-balances", { params }),
        adjust: (payload) => api.post("/hrm/leave-balances/adjust", payload),
    },

    holidays: {
        list: (params = {}) => api.get("/hrm/holidays", { params }),
        create: (payload) => api.post("/hrm/holidays", payload),
        update: (id, payload) => api.put(`/hrm/holidays/${id}`, payload),
        destroy: (id) => api.delete(`/hrm/holidays/${id}`),
    },

    payroll: {
        list: (params = {}) => api.get("/hrm/payroll-runs", { params }),
        activeFrequencies: () => api.get("/hrm/payroll-runs/active-frequencies"),
        preview: (params = {}) => api.get("/hrm/payroll-runs/preview", { params }),
          show: (id, params = {}) => api.get(`/hrm/payroll-runs/${id}`, { params }),
          payslips: (id, params = {}) => api.get(`/hrm/payroll-runs/${id}/payslips`, { params }),
          salarySheetPreview: (id, params) => api.get(`/hrm/payroll-runs/${id}/salary-sheet-preview`, { params }),
          salarySheet: (id, columns) => api.get(`/hrm/payroll-runs/${id}/salary-sheet`, { params: { columns }, responseType: "blob" }),
          generate: (payload) => api.post("/hrm/payroll-runs/generate", payload),
        updateItem: (itemId, payload) => api.put(`/hrm/payroll-items/${itemId}`, payload),
        ytdSummary: (params) => api.get("/hrm/payroll-items/ytd-summary", { params }),
        review: (id) => api.post(`/hrm/payroll-runs/${id}/review`),
        approve: (id) => api.post(`/hrm/payroll-runs/${id}/approve`),
        reject: (id, comment) => api.post(`/hrm/payroll-runs/${id}/reject`, { comment }),
        deleteDraft: (id) => api.delete(`/hrm/payroll-runs/${id}`),
        markPaid: (id, formData) => api.post(`/hrm/payroll-runs/${id}/mark-paid`, formData, { headers: { "Content-Type": "multipart/form-data" } }),
    },

    salaryAdvances: {
        list: (params = {}) => api.get("/hrm/salary-advances", { params }),
        create: (employeeId, payload) => api.post(`/hrm/employees/${employeeId}/salary-advances`, payload),
        approve: (id) => api.post(`/hrm/salary-advances/${id}/approve`),
        reject: (id) => api.post(`/hrm/salary-advances/${id}/reject`),
    },

    requests: {
        list: (params = {}) => api.get("/hrm/requests", { params }),
        pendingCount: () => api.get("/hrm/requests/pending-count"),
        approve: (type, id, comment) => api.post(`/hrm/requests/${type}/${id}/approve`, { comment }),
        reject: (type, id, comment) => api.post(`/hrm/requests/${type}/${id}/reject`, { comment }),
    },

    reports: {
        employeeLookupUrl: "/hrm/reports/employees",
        types: () => api.get("/hrm/reports/types"),
        run: (params = {}) => api.get("/hrm/reports/run", { params }),
        printData: (params = {}) => api.get("/hrm/reports/print-data", { params }),
        exportCsv: (params = {}) => api.get("/hrm/reports/export", { params, responseType: "blob" }),
        exportPdf: (params = {}) => api.get("/hrm/reports/export-pdf", { params, responseType: "blob" }),
    },

    settings: {
        show: () => api.get("/hrm/settings"),
        update: (settings) => api.put("/hrm/settings", { settings }),
    },
};

export const EMPLOYEE_STATUSES = [
    { value: "active", label: "Active", color: "bg-emerald-50 text-emerald-700" },
    { value: "probation", label: "Probation", color: "bg-amber-50 text-amber-700" },
    { value: "on_notice", label: "On Notice", color: "bg-orange-50 text-orange-700" },
    { value: "resigned", label: "Resigned", color: "bg-slate-100 text-slate-600" },
    { value: "terminated", label: "Terminated", color: "bg-red-50 text-red-700" },
    { value: "inactive", label: "Inactive", color: "bg-slate-100 text-slate-500" },
];

export function employeeStatusStyle(status) {
    return EMPLOYEE_STATUSES.find((s) => s.value === status)?.color || "bg-slate-100 text-slate-500";
}

export const ATTENDANCE_STATUSES = [
    { value: "present", code: "P", label: "Present", symbol: "\u2713", tone: "text-emerald-600", color: "bg-emerald-50 text-emerald-700" },
    { value: "absent", code: "A", label: "Absent", symbol: "\u00D7", tone: "text-red-500", color: "bg-red-50 text-red-700" },
    { value: "late", code: "L", label: "Late", symbol: "L", tone: "text-amber-600", color: "bg-amber-50 text-amber-700" },
    { value: "half_day", code: "HD", label: "Half Day", symbol: "\u00BD", tone: "text-orange-600", color: "bg-orange-50 text-orange-700" },
    { value: "wfh", code: "WFH", label: "Work From Home", symbol: "W", tone: "text-sky-600", color: "bg-blue-50 text-blue-700" },
    { value: "leave", code: "LV", label: "On Leave", symbol: "LV", tone: "text-purple-600", color: "bg-purple-50 text-purple-700" },
    { value: "holiday", code: "H", label: "Holiday", symbol: "\u25CB", tone: "text-slate-400", color: "bg-slate-100 text-slate-600" },
    { value: "week_off", code: "WO", label: "Week Off", symbol: "WO", tone: "text-slate-300", color: "bg-slate-50 text-slate-400" },
    { value: "not_marked", code: "-", label: "Not Marked", symbol: "\u00B7", tone: "text-slate-300", color: "bg-slate-100 text-slate-400" },
];

export function attendanceStatusMeta(status) {
    return ATTENDANCE_STATUSES.find((item) => item.value === status) || ATTENDANCE_STATUSES[ATTENDANCE_STATUSES.length - 1];
}

export function attendanceStatusStyle(status) {
    return attendanceStatusMeta(status).color;
}

export const LEAVE_STATUSES = [
    { value: "pending", label: "Pending", color: "bg-amber-50 text-amber-700" },
    { value: "manager_approved", label: "Awaiting HR", color: "bg-sky-50 text-sky-700" },
    { value: "approved", label: "Approved", color: "bg-emerald-50 text-emerald-700" },
    { value: "rejected", label: "Rejected", color: "bg-red-50 text-red-700" },
    { value: "withdrawn", label: "Withdrawn", color: "bg-slate-100 text-slate-600" },
    { value: "cancelled", label: "Cancelled", color: "bg-slate-100 text-slate-600" },
];

export function leaveStatusStyle(status) {
    return LEAVE_STATUSES.find((s) => s.value === status)?.color || "bg-slate-100 text-slate-500";
}

export function leaveStatusLabel(status) {
    return LEAVE_STATUSES.find((s) => s.value === status)?.label || status;
}

export const PAYROLL_STATUSES = [
    { value: "draft", label: "Draft", color: "bg-slate-100 text-slate-600" },
    { value: "review", label: "Pending Approval", color: "bg-amber-50 text-amber-700" },
    { value: "approved", label: "Approved", color: "bg-blue-50 text-blue-700" },
    { value: "paid", label: "Paid", color: "bg-emerald-50 text-emerald-700" },
];

export function payrollStatusStyle(status) {
    return PAYROLL_STATUSES.find((s) => s.value === status)?.color || "bg-slate-100 text-slate-500";
}

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const REQUEST_TYPES = [
    { value: "leave", label: "Leave" },
    { value: "attendance_correction", label: "Attendance" },
    { value: "salary_advance", label: "Salary Advance" },
];
