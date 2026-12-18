import { useEffect, useState } from "react";

import { attendanceStatusStyle, ATTENDANCE_STATUSES, hrmService } from "../../../../services/hrmService";
import { TabLoadError, TabLoading } from "./TabAsyncState";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function AttendanceTab({ employee }) {
    const now = new Date();
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [rows, setRows] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        setLoading(true);
        setError("");
        hrmService.attendance.monthly({ month, year, employee_id: employee.id })
            .then((response) => {
                const found = (response.data?.data?.rows || []).find((row) => row.employee_id === employee.id);
                setRows(found ? found : null);
            })
            .catch((requestError) => {
                setRows(null);
                setError(requestError.response?.data?.message || "Attendance could not be loaded.");
            })
            .finally(() => setLoading(false));
    }, [month, year, employee.id, reloadKey]);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-xs font-medium text-slate-600">Month
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                        {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                    </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-slate-600">Year
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                        {[year - 1, year, year + 1].map((y) => <option key={y} value={y}>{y}</option>)}
                    </select>
                </label>
            </div>

            {loading ? (
                <TabLoading message="Loading attendance..." />
            ) : error ? (
                <TabLoadError message={error} onRetry={() => setReloadKey((key) => key + 1)} />
            ) : rows ? (
                <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
                        {Object.entries(rows.summary).map(([key, value]) => (
                            <div key={key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                                <div className="text-xs capitalize text-slate-500">{key.replace(/_/g, " ")}</div>
                                <div className="text-lg font-semibold text-slate-800">{value}</div>
                            </div>
                        ))}
                    </div>

                    <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        {Object.entries(rows.cells).map(([day, code]) => (
                            <span key={day} title={`Day ${day}: ${codeLabel(code)}`} className={`flex size-10 flex-col items-center justify-center rounded-md leading-none ${cellTone(code)}`}>
                                <span className="text-[10px] font-medium opacity-70">{day}</span>
                                <span className="mt-1 text-[9px] font-bold">{code}</span>
                            </span>
                        ))}
                    </div>
                    <Legend />
                </>
            ) : (
                <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">No attendance recorded for this period.</p>
            )}
        </div>
    );
}

function cellTone(code) {
    if (code === "P") return "bg-emerald-50 text-emerald-700";
    if (code === "A") return "bg-red-50 text-red-700";
    if (code === "L") return "bg-amber-50 text-amber-700";
    if (code === "HD") return "bg-orange-50 text-orange-700";
    if (code === "LV") return "bg-purple-50 text-purple-700";
    if (code === "WFH") return "bg-blue-50 text-blue-700";
    if (code === "H") return "bg-slate-100 text-slate-500";
    if (code === "WO") return "bg-slate-100 text-slate-400";
    return "bg-slate-50 text-slate-300";
}

function codeLabel(code) {
    return ATTENDANCE_STATUSES.find((status) => status.code === code)?.label || "Not Marked";
}

function Legend() {
    return (
        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
            {ATTENDANCE_STATUSES.map((status) => (
                <span key={status.value} className={`rounded-full px-2 py-0.5 font-medium ${attendanceStatusStyle(status.value)}`}>{status.label}</span>
            ))}
        </div>
    );
}
