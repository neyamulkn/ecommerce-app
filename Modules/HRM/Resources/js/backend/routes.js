export default [
    {
        path: "hrm",
        page: "HRMDashboard",
        title: "HRM Dashboard",
        permission: "hrm-dashboard",
    },
    {
        path: "hrm/employees/create",
        page: "HRMEmployeeForm",
        title: "Create HRM Employee",
        permission: "hrm-employees-create",
    },
    {
        path: "hrm/employees/:id/edit",
        page: "HRMEmployeeForm",
        title: "Edit HRM Employee",
        permission: "hrm-employees-edit",
    },
    {
        path: "hrm/employees/:id",
        page: "HRMEmployeeDetails",
        title: "HRM Employee Details",
        permission: "hrm-employees",
    },
    {
        path: "hrm/employees",
        page: "HRMEmployeeList",
        title: "HRM Employee List",
        permission: "hrm-employees",
    },
    {
        path: "hrm/attendance",
        page: "HRMAttendance",
        title: "HRM Attendance",
        permission: "hrm-attendance",
    },
    {
        path: "hrm/leave",
        page: "HRMLeave",
        title: "HRM Leave",
        permission: "hrm-leave",
    },
    {
        path: "hrm/holidays",
        page: "HRMHolidays",
        title: "HRM Holidays",
        permission: "hrm-holidays",
    },
    {
        path: "hrm/payroll",
        page: "HRMPayroll",
        title: "HRM Payroll",
        permission: "hrm-payroll",
    },
    {
        path: "hrm/requests",
        page: "HRMRequests",
        title: "HRM Requests & Approvals",
        permission: "hrm-requests",
    },
    {
        path: "hrm/reports",
        page: "HRMReports",
        title: "HRM Reports",
        permission: "hrm-reports",
    },
    {
        path: "hrm/settings",
        page: "HRMSettings",
        title: "HRM Settings",
        permission: "hrm-settings",
    },
];
