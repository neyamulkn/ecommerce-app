import { Building2 } from "lucide-react";

import MasterDataManager from "../../../components/MasterDataManager";
import { hrmService } from "../../../services/hrmService";

export default function BranchesTab() {
    return (
        <MasterDataManager
            title="Branches"
            description="Physical offices or work locations."
            icon={Building2}
            service={hrmService.branches}
            columns={[
                { key: "name", label: "Name" },
                { key: "code", label: "Code" },
                { key: "phone", label: "Phone" },
            ]}
            buildInitialData={(item) => ({
                name: item?.name || "", code: item?.code || "", address: item?.address || "",
                phone: item?.phone || "", email: item?.email || "",
                is_active: item?.is_active === false ? "inactive" : "active",
            })}
            fields={[
                { name: "name", label: "Branch Name", type: "text", required: true, colSpan: 2 },
                { name: "code", label: "Code", type: "text", required: true },
                { name: "phone", label: "Phone", type: "text" },
                { name: "email", label: "Email", type: "text" },
                { name: "address", label: "Address", type: "textarea", colSpan: 2 },
                { name: "is_active", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
            transformSubmit={(values) => ({ ...values, is_active: values.is_active === "active" })}
        />
    );
}
