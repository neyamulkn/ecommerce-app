import { Briefcase } from "lucide-react";
import { useEffect, useState } from "react";

import MasterDataManager from "../../../components/MasterDataManager";
import { hrmService } from "../../../services/hrmService";

export default function DesignationsTab() {
    const [departments, setDepartments] = useState([]);

    useEffect(() => {
        hrmService.departments.list().then((response) => setDepartments(response.data?.data || []));
    }, []);

    return (
        <MasterDataManager
            title="Designations"
            description="Job titles employees hold within a department."
            icon={Briefcase}
            service={hrmService.designations}
            columns={[{ key: "name", label: "Name" }, { key: "department", label: "Department", render: (item) => item.department?.name || "-" }]}
            buildInitialData={(item) => ({
                name: item?.name || "", department_id: item?.department_id || "",
                description: item?.description || "", is_active: item?.is_active === false ? "inactive" : "active",
            })}
            fields={[
                { name: "name", label: "Designation Name", type: "text", required: true, colSpan: 2 },
                { name: "department_id", label: "Department", type: "select", options: departments.map((department) => ({ value: department.id, label: department.name })) },
                { name: "description", label: "Description", type: "textarea", colSpan: 2 },
                { name: "is_active", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
            transformSubmit={(values) => ({ ...values, department_id: values.department_id || null, is_active: values.is_active === "active" })}
        />
    );
}
