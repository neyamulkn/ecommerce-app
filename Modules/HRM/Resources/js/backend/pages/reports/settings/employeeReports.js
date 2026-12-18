export const employeeReportSettings = {
    employee_list: {
        description: "View the current employee directory with organization and employment filters.",
        filters: ["department", "designation", "branch", "employee_status"],
    },
    headcount_summary: {
        description: "Review headcount by department and employment status.",
        filters: ["department", "designation", "branch", "employee_status"],
    },
    new_joiners: {
        description: "Find employees who joined within a selected date range.",
        filters: ["date_range", "department", "designation", "branch", "employee_status"],
    },
    resignation_termination: {
        description: "Review employee exits within a selected date range.",
        filters: ["date_range", "department", "designation", "branch"],
    },
};
