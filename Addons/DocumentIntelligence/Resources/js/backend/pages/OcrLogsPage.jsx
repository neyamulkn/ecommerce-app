import { ScrollText } from "lucide-react";

import ScanListTable from "./components/ScanListTable.jsx";

const cardClass = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm";

export default function OcrLogsPage() {
    return (
        <div className="space-y-4">
            <div className={cardClass}>
                <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <ScrollText size={19} />
                    </span>
                    <div>
                        <h1 className="text-base font-semibold text-slate-900">OCR Logs</h1>
                        <p className="mt-0.5 text-sm text-slate-500">Diagnostic log of every scan attempt - use this to troubleshoot provider/config issues.</p>
                    </div>
                </div>
            </div>

            <ScanListTable mode="logs" defaultFilters={{ status: "failed" }} />
        </div>
    );
}
