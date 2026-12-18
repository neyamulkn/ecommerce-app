import { FileText, ReceiptText, Wallet } from "lucide-react";
import { useState } from "react";

import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";

import { PageHeader } from "../../components/PageChrome";
import AdjustmentsTab from "./components/AdjustmentsTab";
import CurrentPayrollTab from "./components/CurrentPayrollTab";
import PayslipsTab from "./components/PayslipsTab";

const TABS = [
    { value: "current", label: "Payroll", icon: Wallet },
    { value: "payslips", label: "Payslips", icon: ReceiptText },
    { value: "adjustments", label: "Salary Adjustments", icon: FileText },
];

export default function HRMPayroll() {
    const [activeTab, setActiveTab] = useState("current");
    const [viewingRunId, setViewingRunId] = useState(null);

    return (
        <div className="space-y-5">
            <PageHeader
                title="Payroll"
                description="Generate, review, approve, and pay monthly payroll runs."
            />

            <TabsPage
                tabs={TABS}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                urlParam="tab"
                contentClassName="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
                <TabsContent value="current">
                    <CurrentPayrollTab viewingRunId={viewingRunId} onViewingRunChange={setViewingRunId} />
                </TabsContent>
                <TabsContent value="payslips"><PayslipsTab /></TabsContent>
                <TabsContent value="adjustments"><AdjustmentsTab /></TabsContent>
            </TabsPage>
        </div>
    );
}
