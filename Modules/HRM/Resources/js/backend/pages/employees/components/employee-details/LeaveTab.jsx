import { useEffect, useState } from "react";

import { formatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";

import { hrmService, leaveStatusLabel, leaveStatusStyle } from "../../../../services/hrmService";
import { TabLoadError, TabLoading } from "./TabAsyncState";

export default function LeaveTab({ employee }) {
    const [balances, setBalances] = useState([]);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        setLoading(true);
        setError("");
        Promise.all([
            hrmService.leaveBalances.list({ employee_id: employee.id, year: new Date().getFullYear() }),
            hrmService.leaveRequests.list({ employee_id: employee.id, per_page: 20 }),
        ]).then(([balanceRes, requestRes]) => {
            setBalances(balanceRes.data?.data || []);
            setRequests(requestRes.data?.data || []);
        }).catch((requestError) => {
            setBalances([]);
            setRequests([]);
            setError(requestError.response?.data?.message || "Leave information could not be loaded.");
        }).finally(() => setLoading(false));
    }, [employee.id, reloadKey]);

    if (loading) return <TabLoading message="Loading leave information..." />;
    if (error) return <TabLoadError message={error} onRetry={() => setReloadKey((key) => key + 1)} />;

    const today = getAdminDateInputValue();
    const upcoming = requests.filter((request) => request.status === "approved" && getAdminDateInputValue(request.end_date) >= today);

    return (
        <div className="space-y-5">
            <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Leave Balances ({new Date().getFullYear()})</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                    {balances.map((balance) => (
                        <div key={balance.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                            <div className="text-xs text-slate-500">{balance.leave_type?.name}</div>
                            <div className="text-lg font-semibold text-emerald-600">{balance.remaining} <span className="text-xs font-normal text-slate-400">/ {Number(balance.allocated) + Number(balance.carried_forward)} days</span></div>
                        </div>
                    ))}
                    {!balances.length && <p className="text-sm text-slate-400">No leave balance allocated yet.</p>}
                </div>
            </div>

            {upcoming.length > 0 && (
                <div>
                    <h3 className="mb-2 text-sm font-semibold text-slate-900">Upcoming Leave</h3>
                    <div className="space-y-1.5 text-sm">
                        {upcoming.map((r) => (
                            <div key={r.id} className="flex flex-col gap-1 rounded-md bg-slate-50 px-3 py-2 sm:flex-row sm:justify-between">
                                <span>{r.leave_type?.name}</span>
                                <span className="text-slate-500">{formatDate(r.start_date)} - {formatDate(r.end_date)}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Leave History</h3>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
                    {requests.length ? requests.map((request) => (
                        <div key={request.id} className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <div className="font-medium text-slate-800">{request.leave_type?.name}</div>
                                <div className="text-xs text-slate-500">{formatDate(request.start_date)} to {formatDate(request.end_date)} · {request.days} day(s)</div>
                            </div>
                            <span className={`w-fit rounded-full px-2 py-0.5 text-xs font-medium ${leaveStatusStyle(request.status)}`}>{leaveStatusLabel(request.status)}</span>
                        </div>
                    )) : <p className="p-4 text-sm text-slate-400">No leave history.</p>}
                </div>
            </div>
        </div>
    );
}
