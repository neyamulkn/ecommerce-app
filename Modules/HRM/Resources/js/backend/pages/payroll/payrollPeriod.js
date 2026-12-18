import { formatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";

import { MONTH_NAMES } from "../../services/hrmService";

export function runPeriodLabel(run) {
    if (!run) return "";
    if (!run.frequency || run.frequency === "monthly") return `${MONTH_NAMES[run.month - 1]} ${run.year}`;

    const start = formatDate(getAdminDateInputValue(run.period_start));
    const end = formatDate(getAdminDateInputValue(run.period_end));
    return `${start} - ${end}`;
}
