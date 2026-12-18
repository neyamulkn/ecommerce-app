import { WalletCards } from "lucide-react";

import MasterDataManager from "../../../components/MasterDataManager";
import { hrmService } from "../../../services/hrmService";

export default function SalaryGradesTab() {
    return (
        <MasterDataManager
            title="Salary Grades"
            description="Salary bands used to standardize compensation."
            icon={WalletCards}
            service={hrmService.salaryGrades}
            columns={[{ key: "name", label: "Name" }, { key: "range", label: "Range", render: (item) => `${item.min_salary} - ${item.max_salary}` }]}
            buildInitialData={(item) => ({
                name: item?.name || "", min_salary: item?.min_salary || 0, max_salary: item?.max_salary || 0,
                is_active: item?.is_active === false ? "inactive" : "active",
            })}
            fields={[
                { name: "name", label: "Grade Name", type: "text", required: true, colSpan: 2 },
                { name: "min_salary", label: "Minimum Salary", type: "number", required: true },
                { name: "max_salary", label: "Maximum Salary", type: "number", required: true },
                { name: "is_active", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
            transformSubmit={(values) => ({ ...values, is_active: values.is_active === "active" })}
        />
    );
}
