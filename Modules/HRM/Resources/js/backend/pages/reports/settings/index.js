import { getAdminCalendarDate } from "@backend/utils/adminDateTimeFormat";

import { attendanceReportSettings } from "./attendanceReports";
import { employeeReportSettings } from "./employeeReports";
import { leaveReportSettings } from "./leaveReports";
import { payrollReportSettings } from "./payrollReports";
import { requestReportSettings } from "./requestReports";

const REPORT_SETTINGS = {
    ...employeeReportSettings,
    ...attendanceReportSettings,
    ...leaveReportSettings,
    ...payrollReportSettings,
    ...requestReportSettings,
};

const FILTER_PARAMS = {
    date_range: ["date_from", "date_to"],
    attendance_period: ["period_mode", "month", "date_from", "date_to"],
    month: ["month"],
    year: ["year"],
    employee: ["employee_id"],
    department: ["department_id"],
    designation: ["designation_id"],
    branch: ["branch_id"],
    employee_status: ["status"],
};

export function getReportSettings(type) {
    return REPORT_SETTINGS[type] || {
        description: "Generate the selected HR report using the available filters.",
        filters: [],
    };
}

export function getDefaultReportFilters(type) {
    const today = getAdminCalendarDate();
    const settings = getReportSettings(type);
    const defaults = emptyFilters();

    if (settings.filters.includes("date_range")) {
        defaults.date_from = localDateValue(new Date(today.getFullYear(), today.getMonth(), 1));
        defaults.date_to = localDateValue(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    }

    if (settings.filters.includes("month")) {
        defaults.month = localDateValue(today).slice(0, 7);
    }

    if (settings.filters.includes("attendance_period")) {
        defaults.period_mode = "month";
        defaults.month = localDateValue(today).slice(0, 7);
        defaults.date_from = localDateValue(new Date(today.getFullYear(), today.getMonth(), 1));
        defaults.date_to = localDateValue(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    }

    if (settings.filters.includes("year")) {
        defaults.year = String(today.getFullYear());
    }

    return defaults;
}

export function reportRequestParams(type, filters) {
    const allowedParams = new Set(
        getReportSettings(type).filters.flatMap((filter) => FILTER_PARAMS[filter] || []),
    );

    const params = Object.fromEntries(
        Object.entries(filters).filter(([key, value]) => (
            allowedParams.has(key) && value !== "" && value !== null && value !== undefined
        )),
    );

    if (params.period_mode === "custom") {
        delete params.month;
    } else if (params.month) {
        const [year, month] = params.month.split("-").map(Number);
        params.date_from = `${params.month}-01`;
        params.date_to = localDateValue(new Date(year, month, 0));
        delete params.month;
    }

    delete params.period_mode;

    if (type === "attendance_details") {
        params.view_mode = "summary";
    }

    return params;
}

function emptyFilters() {
    return {
        date_from: "",
        date_to: "",
        period_mode: "",
        month: "",
        year: "",
        employee_id: "",
        department_id: "",
        designation_id: "",
        branch_id: "",
        status: "",
    };
}

function localDateValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}
