import { BriefcaseBusiness } from "lucide-react";

import MasterDataManager from "../../../components/MasterDataManager";
import { hrmService } from "../../../services/hrmService";

export default function EmploymentTypesTab() {
    return (
        <MasterDataManager
            title="Employment Types"
            description="Choose whether each employment arrangement uses probation or has a fixed end date."
            icon={BriefcaseBusiness}
            service={hrmService.employmentTypes}
            columns={[
                { key: "name", label: "Name" },
                { key: "has_probation_period", label: "Probation", render: (item) => item.has_probation_period ? "Yes" : "No" },
                { key: "has_contract_end_date", label: "Fixed End Date", render: (item) => item.has_contract_end_date ? "Yes" : "No" },
            ]}
            buildInitialData={(item) => ({
                name: item?.name || "",
                has_probation_period: item?.has_probation_period ? "yes" : "no",
                has_contract_end_date: item?.has_contract_end_date ? "yes" : "no",
                is_active: item?.is_active === false ? "inactive" : "active",
            })}
            fields={[
                { name: "name", label: "Employment Type Name", type: "text", required: true, colSpan: 2, placeholder: "e.g. Full-time, Contract, Intern" },
                { name: "has_probation_period", label: "Does this type use probation?", type: "select", options: [{ value: "no", label: "No" }, { value: "yes", label: "Yes — track probation end date" }] },
                { name: "has_contract_end_date", label: "Does this employment have a fixed end date?", type: "select", options: [{ value: "no", label: "No" }, { value: "yes", label: "Yes — track employment end date" }] },
                { name: "is_active", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
            transformSubmit={(values) => ({
                name: values.name,
                has_probation_period: values.has_probation_period === "yes",
                has_contract_end_date: values.has_contract_end_date === "yes",
                is_active: values.is_active === "active",
            })}
        />
    );
}
