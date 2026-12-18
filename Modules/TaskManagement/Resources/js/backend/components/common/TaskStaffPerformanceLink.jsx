import { Link } from "react-router-dom";

import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";

import { taskPerformanceDateQuery } from "../../utils/taskPerformanceFilters";

export default function TaskStaffPerformanceLink({ staffId, name, filters }) {
    const { user } = useAuth();
    const can = useCan();
    const allowed = staffId && can("task-management-reports")
        && (can("task-management-tasks-manage") || Number(user?.id) === Number(staffId));

    return allowed ? (
        <Link to={`/admin/task-management/reports/staff-performance/${staffId}${taskPerformanceDateQuery(filters)}`} title={`View ${name} task performance`} className="text-sky-700 underline-offset-4 hover:underline">{name}</Link>
    ) : name || "Unassigned";
}
