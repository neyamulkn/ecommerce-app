import { Users } from "lucide-react";
import { useEffect, useState } from "react";

import MasterDataManager from "../../../components/MasterDataManager";
import { hrmService } from "../../../services/hrmService";

export default function DepartmentsTab() {
    const [branches, setBranches] = useState([]);

    useEffect(() => {
        hrmService.branches.list().then((response) => setBranches(response.data?.data || []));
    }, []);

    return (
        <MasterDataManager
            title="Departments"
            description="Organizational units employees belong to."
            icon={Users}
            service={hrmService.departments}
            columns={[{ key: "name", label: "Name" }, { key: "code", label: "Code" }, { key: "branch", label: "Branch", render: (item) => item.branch?.name || "-" }]}
            buildInitialData={(item) => ({
                name: item?.name || "", code: item?.code || "", branch_id: item?.branch_id || "",
                description: item?.description || "", is_active: item?.is_active === false ? "inactive" : "active",
            })}
            fields={[
                { name: "name", label: "Department Name", type: "text", required: true },
                { name: "code", label: "Code", type: "text", required: true },
                { name: "branch_id", label: "Branch", type: "select", options: branches.map((branch) => ({ value: branch.id, label: branch.name })) },
                { name: "description", label: "Description", type: "textarea", colSpan: 2 },
                { name: "is_active", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
            transformSubmit={(values) => ({ ...values, branch_id: values.branch_id || null, is_active: values.is_active === "active" })}
        />
    );
}
