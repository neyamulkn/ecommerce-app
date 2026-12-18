const STATUS_COLUMNS = [
    { index: 4, short: "P", label: "Present", className: "bg-emerald-50 text-emerald-700" },
    { index: 5, short: "L", label: "Late", className: "bg-amber-50 text-amber-700" },
    { index: 6, short: "A", label: "Absent", className: "bg-rose-50 text-rose-700" },
    { index: 7, short: "HD", label: "Half Day", className: "bg-orange-50 text-orange-700" },
    { index: 8, short: "WFH", label: "Work From Home", className: "bg-violet-50 text-violet-700" },
    { index: 9, short: "LV", label: "Leave", className: "bg-sky-50 text-sky-700" },
    { index: 10, short: "H", label: "Holiday", className: "bg-yellow-50 text-yellow-700" },
    { index: 11, short: "WO", label: "Week Off", className: "bg-slate-100 text-slate-700" },
    { index: 12, short: "NM", label: "Not Marked", className: "bg-orange-50 text-orange-700" },
];

export default function AttendanceOverviewReport({ loading, rows = [] }) {
    if (loading) {
        return <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400 shadow-sm">Loading attendance overview...</div>;
    }

    if (!rows.length) {
        return (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
                <p className="text-sm font-semibold text-slate-700">No attendance found</p>
                <p className="mt-1 text-sm text-slate-500">Try widening the date range or clearing a filter.</p>
            </div>
        );
    }

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                <div><h2 className="text-sm font-semibold text-slate-800">Employee Attendance Summary</h2><p className="text-xs text-slate-500">One row per employee. Choose Daily Details above when you need the complete day-by-day print or PDF.</p></div>
                <div className="flex flex-wrap gap-1.5">
                    {STATUS_COLUMNS.map((column) => <span key={column.short} title={column.label} className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${column.className}`}>{column.short} = {column.label}</span>)}
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] text-sm">
                    <thead className="bg-white text-left text-xs font-medium text-slate-500">
                        <tr>
                            <th className="sticky left-0 z-10 bg-white px-4 py-3">Employee</th>
                            <th className="px-3 py-3">Department / Location</th>
                            {STATUS_COLUMNS.map((column) => <th key={column.short} title={column.label} className="px-2 py-3 text-center">{column.short}</th>)}
                            <th className="px-3 py-3 text-right">Worked</th>
                            <th className="px-4 py-3 text-right">OT</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {rows.map((row) => (
                            <tr key={row[0] || row[1]} className="hover:bg-slate-50/70">
                                <td className="sticky left-0 z-10 bg-white px-4 py-3"><div className="font-medium text-slate-800">{row[1]}</div><div className="text-xs text-slate-500">{row[0] || "-"}</div></td>
                                <td className="px-3 py-3"><div className="text-slate-700">{row[2] || "Unassigned"}</div><div className="text-xs text-slate-500">{row[3] || "No location"}</div></td>
                                {STATUS_COLUMNS.map((column) => <td key={column.short} className="px-2 py-3 text-center"><span className={`inline-grid min-w-7 place-items-center rounded-md px-1.5 py-1 text-xs font-semibold ${column.className}`}>{row[column.index] ?? 0}</span></td>)}
                                <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-700">{row[13] || "0h 00m"}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">{row[14] || "0h 00m"}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
