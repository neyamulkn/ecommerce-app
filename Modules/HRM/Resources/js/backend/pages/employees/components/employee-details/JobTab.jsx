import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { formatDate } from "@backend/utils/adminDateTimeFormat";

import TransferEmployeeModal from "./TransferEmployeeModal";

export default function JobTab({ employee, onTransferred }) {
    const can = useCan();
    const [transferOpen, setTransferOpen] = useState(false);

    return (
        <div className="space-y-5">
            <div className="grid gap-5 md:grid-cols-2">
                <InfoCard title="Employment">
                    <Row label="Department" value={employee.department?.name} />
                    <Row label="Designation" value={employee.designation?.name} />
                    <Row label="Branch" value={employee.branch?.name} />
                    <Row label="Reporting Manager" value={employee.reporting_manager?.name} />
                    <Row label="Employment Type" value={employee.employment_type?.name} />
                    <Row label="Shift" value={employee.shift?.name} />
                </InfoCard>

                <InfoCard title="Timeline">
                    <Row label="Joining Date" value={formatDate(employee.joining_date)} />
                    <Row label="Probation End Date" value={formatDate(employee.probation_end_date)} />
                    <Row label="Contract End Date" value={formatDate(employee.contract_end_date)} />
                    {employee.resigned_at && <Row label="Exit Date" value={formatDate(employee.resigned_at)} />}
                    {employee.resignation_reason && <Row label="Resignation Reason" value={employee.resignation_reason} />}
                    {employee.termination_reason && <Row label="Termination Reason" value={employee.termination_reason} />}
                </InfoCard>
            </div>

            <div>
                <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">Promotion / Transfer History</h3>
                    {can("hrm-employees-transfer") ? (
                        <Button type="button" size="sm" variant="outline" onClick={() => setTransferOpen(true)}>Record Transfer / Promotion</Button>
                    ) : null}
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
                    {employee.transfers?.length ? employee.transfers.map((transfer) => (
                        <div key={transfer.id} className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center">
                            <div className="flex items-center gap-2 sm:w-28 sm:shrink-0">
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize">{transfer.type}</span>
                                <span className="text-xs text-slate-400 sm:hidden">{formatDate(transfer.effective_date)}</span>
                            </div>
                            <div className="min-w-0 flex-1 space-y-1 text-xs">
                                <ChangeRow label="Department" from={transfer.from_department?.name} to={transfer.to_department?.name} />
                                <ChangeRow label="Designation" from={transfer.from_designation?.name} to={transfer.to_designation?.name} />
                            </div>
                            <span className="hidden shrink-0 text-xs text-slate-400 sm:block">{formatDate(transfer.effective_date)}</span>
                        </div>
                    )) : <p className="p-4 text-sm text-slate-400">No transfer or promotion history.</p>}
                </div>
            </div>

            <TransferEmployeeModal
                employee={employee}
                open={transferOpen}
                onClose={() => setTransferOpen(false)}
                onSaved={onTransferred}
            />
        </div>
    );
}

function InfoCard({ title, children }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">{title}</h3>
            <div className="space-y-2">{children}</div>
        </div>
    );
}

function ChangeRow({ label, from, to }) {
    return (
        <div className="flex min-w-0 items-center gap-2 text-slate-600">
            <span className="w-20 shrink-0 text-slate-400">{label}</span>
            <span className="truncate">{from || "-"}</span>
            <ArrowRight size={11} className="shrink-0 text-slate-400" />
            <span className="truncate font-medium text-slate-800">{to || "-"}</span>
        </div>
    );
}

function Row({ label, value }) {
    return (
        <div className="flex justify-between gap-4 text-sm">
            <span className="text-slate-500">{label}</span>
            <span className="text-right font-medium text-slate-800">{value || "-"}</span>
        </div>
    );
}
