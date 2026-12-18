import { History } from "lucide-react";
import { useEffect, useState } from "react";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState } from "../../../components/PageChrome";
import { hrmService, payrollStatusStyle, PAYROLL_STATUSES } from "../../../services/hrmService";
import { runPeriodLabel } from "../payrollPeriod";

const FREQUENCY_FILTERS = [
    { value: "", label: "All Frequencies" },
    { value: "monthly", label: "Monthly" },
    { value: "weekly", label: "Weekly" },
    { value: "biweekly", label: "Biweekly" },
];

export default function HistoryTab({ onView, refreshKey = 0 }) {
    const currency = getDefaultCurrencyCode();
    const [runs, setRuns] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState("");
    const [frequency, setFrequency] = useState("");
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);

    useEffect(() => { setPage(1); }, [status, frequency, refreshKey]);

    useEffect(() => {
        setLoading(true);
        hrmService.payroll.list({ page, per_page: perPage, status: status || undefined, frequency: frequency || undefined })
            .then((response) => {
                setRuns(response.data?.data || []);
                setMeta(response.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load payroll history"))
            .finally(() => setLoading(false));
    }, [refreshKey, status, frequency, page, perPage]);

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">All Statuses</option>
                    {PAYROLL_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
                    {FREQUENCY_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Period</th>
                            <th className="px-4 py-3">Frequency</th>
                            <th className="px-4 py-3">Employees</th>
                            <th className="px-4 py-3">Total Net</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">Loading...</td></tr>
                        ) : runs.length ? runs.map((run) => (
                            <tr key={run.id} className="transition hover:bg-slate-50">
                                <td className="px-4 py-3 font-medium text-slate-800">{runPeriodLabel(run)}</td>
                                <td className="px-4 py-3 text-slate-500 capitalize">{run.frequency || "monthly"}</td>
                                <td className="px-4 py-3 text-slate-500">{run.items_count}</td>
                                <td className="px-4 py-3 font-semibold text-slate-800">{money(run.total_net, currency)}</td>
                                <td className="px-4 py-3">
                                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${payrollStatusStyle(run.status)}`}>{PAYROLL_STATUSES.find((s) => s.value === run.status)?.label}</span>
                                </td>
                                <td className="px-4 py-3 text-right">
                                    <Button type="button" size="sm" variant="outline" onClick={() => onView(run.id)}>{run.status === "draft" ? "Review Draft" : "View Sheet"}</Button>
                                </td>
                            </tr>
                        )) : (
                            <tr><td colSpan={6} className="p-0"><EmptyState icon={History} title="No payroll runs yet" description="Use the options above to generate your first payroll." /></td></tr>
                        )}
                    </tbody>
                </table>
                <DataTablePagination
                    type="paginate"
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={perPage}
                    onPerPageChange={(value) => { setPerPage(value); setPage(1); }}
                    perPageOptions={[15, 25, 50]}
                />
            </div>
        </div>
    );
}
