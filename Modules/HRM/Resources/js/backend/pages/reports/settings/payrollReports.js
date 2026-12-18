export const payrollReportSettings = {
    payroll_summary: {
        description: "Review payroll totals and processing status for the selected period.",
        filters: ["date_range"],
        dateLabel: "Payroll Period",
    },
    salary_payment: {
        description: "Review paid salary records by employee and payroll period.",
        filters: ["date_range", "employee", "department", "designation", "branch", "employee_status"],
        dateLabel: "Payroll Period",
    },
};
