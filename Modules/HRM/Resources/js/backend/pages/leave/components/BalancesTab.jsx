import { Edit3, Search, Wallet } from "lucide-react";
import { useEffect, useState } from "react";

import Avatar from "@backend/components/common/Avatar";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

import { Card, EmptyState } from "../../../components/PageChrome";
import { hrmService } from "../../../services/hrmService";

const PAGE_SIZE = 9;

export default function BalancesTab() {
    const can = useCan();
    const currentYear = new Date().getFullYear();
    const [year, setYear] = useState(currentYear);
    const [departmentId, setDepartmentId] = useState("");
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [departments, setDepartments] = useState([]);
    const [groups, setGroups] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);

    const load = () => {
        setLoading(true);
        hrmService.leaveBalances.list({
            year,
            department_id: departmentId || undefined,
            search: debouncedSearch || undefined,
            page,
            per_page: PAGE_SIZE,
        }).then((response) => {
            const payload = response.data?.data || {};
            setGroups(payload.items || []);
            setMeta(payload.meta || { current_page: 1, last_page: 1, total: 0 });
        }).catch((error) => {
            setGroups([]);
            toastNotify.error(error.response?.data?.message || "Failed to load balances");
        }).finally(() => setLoading(false));
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 300);

        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => { load(); }, [year, departmentId, debouncedSearch, page]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        hrmService.departments.list()
            .then((response) => setDepartments(response.data?.data || []))
            .catch(() => setDepartments([]));
    }, []);

    const adjust = (balance, employee) => {
        openFormModal({
            mode: "edit",
            title: `Adjust ${balance.leave_type?.name} — ${employee.name}`,
            buttonName: "Save Balance",
            maxWidth: "sm:max-w-md",
            initialData: { allocated: balance.allocated, carried_forward: balance.carried_forward },
            fields: [
                { name: "allocated", label: "Allocated Days", type: "number", required: true },
                { name: "carried_forward", label: "Unused Days from Last Year", type: "number", helperText: "Unused leave transferred automatically from the previous year." },
            ],
            onSubmit: async ({ inputValues }) => {
                try {
                    const response = await hrmService.leaveBalances.adjust({
                        employee_id: balance.employee_id,
                        leave_type_id: balance.leave_type_id,
                        year,
                        allocated: Number(inputValues.allocated),
                        carried_forward: Number(inputValues.carried_forward || 0),
                    });
                    toastNotify.success(response.data?.message || "Balance updated.");
                    load();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Update failed");
                    throw error;
                }
            },
        });
    };

    return (
        <div className="space-y-4">
            <Card className="p-4">
                <div className="grid gap-3 md:grid-cols-[minmax(240px,1fr)_220px_150px] md:items-end">
                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-600">Search Employee</label>
                        <div className="relative">
                            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Name, employee ID, phone or email"
                                className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm"
                            />
                        </div>
                    </div>
                    {departments.length > 0 && (
                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">Department</label>
                            <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={departmentId} onChange={(event) => { setDepartmentId(event.target.value); setPage(1); }}>
                                <option value="">All Departments</option>
                                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                            </select>
                        </div>
                    )}
                    <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-600">Balance Year</label>
                        <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={year} onChange={(event) => { setYear(Number(event.target.value)); setPage(1); }}>
                            {[currentYear - 1, currentYear, currentYear + 1].map((optionYear) => <option key={optionYear} value={optionYear}>{optionYear}</option>)}
                        </select>
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>Employee-wise balances · {PAGE_SIZE} employees per page</span>
                    <span>{meta.total || 0} employee(s)</span>
                </div>
            </Card>

            {loading ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }, (_, index) => <Card key={index} className="h-64 animate-pulse bg-slate-50" />)}
                </div>
            ) : groups.length ? (
                <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {groups.map(({ employee, balances }) => (
                            <BalanceCard key={employee.id} employee={employee} balances={balances} canAdjust={can("hrm-leave-approve")} onAdjust={adjust} />
                        ))}
                    </div>
                    <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} />
                </>
            ) : (
                <Card><EmptyState icon={Wallet} title="No employees found" description="No current employees match the selected search and department filters." /></Card>
            )}
        </div>
    );
}

function BalanceCard({ employee, balances, canAdjust, onAdjust }) {
    const totalAvailable = balances.reduce((total, balance) => total + Number(balance.remaining || 0), 0);
    const totalUsed = balances.reduce((total, balance) => total + Number(balance.used || 0), 0);

    return (
        <Card className="overflow-hidden transition-shadow hover:shadow-md">
            <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white p-4">
                <Avatar name={employee.name} imageUrl={employee.photo_url} size="md" />
                <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-900">{employee.name}</div>
                    <div className="truncate text-xs text-slate-500">{employee.employee_number}{employee.department?.name ? ` · ${employee.department.name}` : ""}</div>
                </div>
                <div className="text-right">
                    <div className="text-lg font-bold text-emerald-600">{formatDays(totalAvailable)}</div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">Available</div>
                </div>
            </div>

            <div className="divide-y divide-slate-100 px-4">
                {balances.map((balance) => (
                    <div key={balance.id} className="grid grid-cols-[minmax(0,1fr)_44px_44px_34px] items-center gap-2 py-3 text-sm">
                        <div className="min-w-0">
                            <div className="truncate font-medium text-slate-700">{balance.leave_type?.name}</div>
                            <div className="text-[11px] text-slate-400">
                                {formatDays(Number(balance.allocated) + Number(balance.carried_forward || 0))} total
                                {Number(balance.carried_forward || 0) > 0 ? ` · ${formatDays(balance.carried_forward)} from last year` : ""}
                            </div>
                        </div>
                        <Metric value={balance.used} label="Used" tone="text-red-500" />
                        <Metric value={balance.remaining} label="Left" tone="text-emerald-600" />
                        <div className="text-right">
                            {canAdjust && (
                                <button type="button" title={`Adjust ${balance.leave_type?.name} balance for ${employee.name}`} onClick={() => onAdjust(balance, employee)} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-cPrimary50 hover:text-cPrimary600">
                                    <Edit3 size={14} />
                                </button>
                            )}
                        </div>
                    </div>
                ))}
                {!balances.length && <p className="py-6 text-center text-sm text-slate-400">No active leave types configured.</p>}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-xs">
                <span className="text-slate-500">All leave types</span>
                <span className="font-medium text-slate-600">{formatDays(totalUsed)} used</span>
            </div>
        </Card>
    );
}

function Metric({ value, label, tone }) {
    return (
        <div className="text-center">
            <div className={`font-semibold ${tone}`}>{formatDays(value)}</div>
            <div className="text-[10px] text-slate-400">{label}</div>
        </div>
    );
}

function formatDays(value) {
    const days = Number(value || 0);
    return Number.isInteger(days) ? days : days.toFixed(1);
}
