import { History } from "lucide-react";

import ScanListTable from "./components/ScanListTable.jsx";

const cardClass = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm";

export default function ScanHistoryPage() {
    return (
        <div className="space-y-4">
            <div className={cardClass}>
                <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <History size={19} />
                    </span>
                    <div>
                        <h1 className="text-base font-semibold text-slate-900">Scan History</h1>
                        <p className="mt-0.5 text-sm text-slate-500">Every OCR scan and its parsed vs. staff-reviewed result, across all modules.</p>
                    </div>
                </div>
            </div>

            <ScanListTable mode="history" />
        </div>
    );
}
