import { Cpu, Files, ScanLine, Settings2 } from "lucide-react";
import { useState } from "react";

import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import useCan from "@backend/hooks/useCan";

import DocumentTypesTab from "./components/DocumentTypesTab.jsx";
import EngineSettingsTab from "./components/EngineSettingsTab.jsx";
import ProvidersTab from "./components/ProvidersTab.jsx";

const SETTINGS_TABS = [
    { value: "engine", label: "Engine", icon: Settings2 },
    { value: "document-types", label: "Document Types", icon: Files },
    { value: "providers", label: "Providers", icon: Cpu },
];

export default function OcrSettingsPage() {
    const can = useCan();
    const canManage = can("document-intelligence-settings-edit");
    const [activeTab, setActiveTab] = useState(SETTINGS_TABS[0].value);

    return (
        <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <ScanLine size={19} />
                    </span>
                    <div>
                        <h1 className="text-base font-semibold text-slate-900">Document Intelligence (OCR) Settings</h1>
                        <p className="mt-0.5 text-sm text-slate-500">Engine, document types, and provider roadmap for OCR auto-fill across CRM and Ecommerce.</p>
                    </div>
                </div>
            </div>

            <div className="grid items-stretch gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
                <TabsPage
                    tabs={SETTINGS_TABS}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    orientation="vertical"
                    urlParam="tab"
                >
                    <TabsContent value="engine" className="mt-0">
                        {activeTab === "engine" ? <EngineSettingsTab canManage={canManage} /> : null}
                    </TabsContent>

                    <TabsContent value="document-types" className="mt-0">
                        {activeTab === "document-types" ? <DocumentTypesTab canManage={canManage} /> : null}
                    </TabsContent>

                    <TabsContent value="providers" className="mt-0">
                        {activeTab === "providers" ? <ProvidersTab /> : null}
                    </TabsContent>
                </TabsPage>
            </div>

            {!canManage ? (
                <p className="text-xs text-slate-400">You have view-only access to OCR Settings.</p>
            ) : null}
        </div>
    );
}
