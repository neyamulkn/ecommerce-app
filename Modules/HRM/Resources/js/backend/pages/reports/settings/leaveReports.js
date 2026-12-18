export const leaveReportSettings = {
    leave_summary: {
        description: "Summarize approved leave taken during a selected date range.",
        filters: ["date_range", "employee", "department", "designation", "branch", "employee_status"],
    },
    leave_balance: {
        description: "Review allocated, used, and remaining leave balances for a selected year.",
        filters: ["year", "employee", "department", "designation", "branch", "employee_status"],
    },
};
