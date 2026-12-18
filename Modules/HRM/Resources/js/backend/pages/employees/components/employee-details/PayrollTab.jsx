import { useEffect, useState } from "react";

import { getPayoutMethodFields, usePaymentMethods } from "@backend/components/input/payment";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { hrmService } from "../../../../services/hrmService";
import { TabLoadError, TabLoading } from "./TabAsyncState";

export default function PayrollTab({ employee }) {
    const { methods: payoutMethods } = usePaymentMethods("payout_profile");
    const [advances, setAdvances] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        setLoading(true);
        setError("");
        hrmService.salaryAdvances.list({ employee_id: employee.id })
            .then((response) => setAdvances(response.data?.data || []))
            .catch((requestError) => {
                setAdvances([]);
                setError(requestError.response?.data?.message || "Salary advance history could not be loaded.");
            })
            .finally(() => setLoading(false));
    }, [employee.id, reloadKey]);

    return (
        <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <InfoCard label="Basic Salary" value={formatCurrency(employee.basic_salary)} />
                <InfoCard label="Gross Salary" value={formatCurrency(employee.gross_salary)} />
                <InfoCard label="Payment Frequency" value={employee.payment_frequency} capitalize />
                <InfoCard label="Payment Method" value={payoutMethods.find((method) => method.value === employee.salary_payment_method)?.label} />
            </div>

            {employee.salary_payment_method ? <SalaryPaymentProfile employee={employee} methods={payoutMethods} /> : null}

            <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Allowances</h3>
                {employee.allowances?.length ? (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
                        {employee.allowances.map((row, index) => (
                            <div key={index} className="flex justify-between p-3 text-sm">
                                <span>{row.name}</span>
                                <span className="text-slate-600">
                                    {row.type === "percentage" ? `${row.amount}%` : formatCurrency(row.amount)}
                                </span>
                            </div>
                        ))}
                    </div>
                ) : <p className="text-sm text-slate-400">No allowances configured.</p>}
            </div>

            <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Salary Advances</h3>
                {loading ? (
                    <TabLoading message="Loading salary advances..." />
                ) : error ? (
                    <TabLoadError message={error} onRetry={() => setReloadKey((key) => key + 1)} />
                ) : advances.length ? (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
                        {advances.map((advance) => (
                            <div key={advance.id} className="flex justify-between p-3 text-sm">
                                <span>{formatCurrency(advance.amount)}{advance.reason ? ` - ${advance.reason}` : ""}</span>
                                <span className="capitalize text-slate-500">{advance.status}</span>
                            </div>
                        ))}
                    </div>
                ) : <p className="text-sm text-slate-400">No salary advance history.</p>}
            </div>

            <p className="text-xs text-slate-400">Full payslip history is available from the Payroll - Payslips tab.</p>
        </div>
    );
}

function SalaryPaymentProfile({ employee, methods }) {
    const method = methods.find((option) => option.value === employee.salary_payment_method);
    const details = employee.salary_payment_details || {};
    const rows = getPayoutMethodFields(method?.type || employee.salary_payment_method)
        .map((field) => [field.label, field.sensitive ? maskValue(details[field.name]) : details[field.name]])
        .filter(([, value]) => value);

    return (
        <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Salary Payment Profile</h3>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <span className="text-sm text-slate-500">Method</span>
                    <span className="text-sm font-semibold text-slate-800">{method?.label || employee.salary_payment_method}</span>
                </div>
                {rows.length ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                        {rows.map(([label, value]) => <DetailRow key={label} label={label} value={value} />)}
                    </div>
                ) : <p className="text-sm text-slate-400">No additional payout details required.</p>}
            </div>
        </div>
    );
}

function DetailRow({ label, value }) {
    return <div><p className="text-xs text-slate-500">{label}</p><p className="mt-0.5 text-sm font-medium text-slate-800">{value}</p></div>;
}

function maskValue(value) {
    const text = String(value || "");
    if (! text) return "";
    if (text.length <= 4) return text;

    return `${"*".repeat(Math.min(6, text.length - 4))}${text.slice(-4)}`;
}

function InfoCard({ label, value, capitalize }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="text-xs text-slate-500">{label}</div>
            <div className={`text-lg font-semibold text-slate-800 ${capitalize ? "capitalize" : ""}`}>{value ?? "-"}</div>
        </div>
    );
}
