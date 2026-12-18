const attendanceFilters = ["date_range", "employee", "department", "designation", "branch", "employee_status"];

export const attendanceReportSettings = {
    attendance_details: {
        description: "Start with a fast employee summary, then print or download either the summary or full daily attendance details.",
        filters: ["attendance_period", "employee", "department", "designation", "branch", "employee_status"],
    },
    attendance_summary: {
        description: "Compare worked days, attendance status, total hours, and overtime for a selected period.",
        filters: ["month", "employee", "department", "designation", "branch", "employee_status"],
    },
    late_absence: {
        description: "Identify late arrivals and absences during a selected period.",
        filters: attendanceFilters,
    },
    overtime: {
        description: "Review employees with recorded overtime during a selected period.",
        filters: attendanceFilters,
    },
};
