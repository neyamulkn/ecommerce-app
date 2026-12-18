import { Link } from "react-router-dom";

import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";

export default function CrmStaffPerformanceLink({ staffId, name }) {
    const { user } = useAuth();
    const can = useCan();
    const canView = staffId && can("crm-reports")
        && (can("crm-leads-view-all") || Number(user?.id) === Number(staffId));

    if (!canView) return name || "-";

    return (
        <Link
            to={`/admin/crm/reports/staff-performance/${staffId}`}
            title={`View ${name || "staff"} performance`}
            className="text-sky-700 underline-offset-4 hover:underline"
        >
            {name || "View performance"}
        </Link>
    );
}
