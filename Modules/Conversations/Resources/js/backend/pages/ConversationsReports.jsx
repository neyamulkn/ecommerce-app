import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, LoaderCircle, MessageCircle, Printer, RefreshCw, Users, Workflow } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { Input } from "@backend/components/ui/input";
import StaffSelect from "@backend/components/input/StaffSelect";
import { toastNotify } from "@backend/utils/toast";

import { CHANNELS, conversationsService } from "../services/conversationsService";

const EMPTY = { conversations: {}, messages: {}, leads: {}, channels: [], staff: [], accounts: [], automations: {} };

export default function ConversationsReports() {
    const [searchParams] = useSearchParams();
    const [filters, setFilters] = useState({ date_from: searchParams.get("date_from") || "", date_to: searchParams.get("date_to") || "", assigned_to: searchParams.get("assigned_to") || "", channel: "", account_id: "" });
    const [accounts, setAccounts] = useState([]);
    const [report, setReport] = useState(EMPTY);
    const [loading, setLoading] = useState(true);

    const params = () => Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ""));
    const load = async () => {
        setLoading(true);
        try {
            const [reportResponse, metaResponse] = await Promise.all([conversationsService.reports.show(params()), conversationsService.meta()]);
            setReport({ ...EMPTY, ...(reportResponse.data?.data || {}) });
            setAccounts(metaResponse.data?.data?.accounts || []);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load conversation reports.");
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    return (
        <div className="space-y-5 print:p-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Conversation Reports</h1><p className="mt-1 text-sm text-slate-500">Conversation, delivery, CRM, staff, account, and automation performance.</p></div>
                <div className="flex gap-2 print:hidden"><Button variant="outline" className="gap-2" onClick={() => window.print()}><Printer size={15} />Print / PDF</Button><a href={conversationsService.reports.exportUrl(params())}><Button className="gap-2"><Download size={15} />Export Excel CSV</Button></a></div>
            </div>

            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-6 dark:border-slate-700 dark:bg-cDarkView print:hidden">
                <Field label="From"><Input type="date" value={filters.date_from} onChange={(e) => setFilters((v) => ({ ...v, date_from: e.target.value }))} /></Field>
                <Field label="To"><Input type="date" value={filters.date_to} onChange={(e) => setFilters((v) => ({ ...v, date_to: e.target.value }))} /></Field>
                <Field label="Channel"><select value={filters.channel} onChange={(e) => setFilters((v) => ({ ...v, channel: e.target.value, account_id: "" }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">All channels</option>{CHANNELS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
                <Field label="Account"><select value={filters.account_id} onChange={(e) => setFilters((v) => ({ ...v, account_id: e.target.value }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">All accounts</option>{accounts.filter((item) => !filters.channel || item.channel === filters.channel).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>
                <Field label="Assigned Staff"><StaffSelect value={filters.assigned_to} status="" clearable placeholder="All assigned staff" onChange={(value) => setFilters((current) => ({ ...current, assigned_to: value }))} /></Field>
                <div className="flex items-end"><Button type="button" className="w-full gap-2" onClick={load}><RefreshCw size={15} />Apply filters</Button></div>
            </div>

            {loading ? <div className="flex min-h-64 items-center justify-center"><LoaderCircle className="animate-spin" /></div> : <>
                <Table title="Channel report" columns={[["label", "Channel"], ["conversations", "Conversations"], ["incoming", "Incoming"], ["outgoing", "Outgoing"], ["failed", "Failed"], ["leads", "CRM leads"]]} rows={report.channels} />
                <Section title="Conversation report" icon={MessageCircle} values={report.conversations} />
                <Section title="Message report" icon={MessageCircle} values={report.messages} />
                <div className="grid gap-5 lg:grid-cols-2"><Table title="Staff report" columns={[["name", "Staff"], ["replies", "Replies"]]} rows={report.staff} /><Table title="Account report" columns={[["name", "Account"], ["channel", "Channel"], ["conversations", "Conversations"], ["incoming", "Incoming"], ["outgoing", "Outgoing"], ["failed", "Failed"]]} rows={report.accounts} /></div>
                <div className="grid gap-5 lg:grid-cols-2"><Section title="Lead report" icon={Users} values={report.leads} /><Section title="Automation report" icon={Workflow} values={report.automations} /></div>
            </>}
        </div>
    );
}

function Section({ title, icon: Icon, values = {} }) { return <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-cDarkView"><h2 className="flex items-center gap-2 font-semibold"><Icon size={17} />{title}</h2><div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{Object.entries(values).map(([key, value]) => <div key={key} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800"><p className="text-xs capitalize text-slate-500">{key.replaceAll("_", " ")}</p><p className="mt-1 text-xl font-bold">{value || 0}</p></div>)}</div></section>; }
function Table({ title, columns, rows = [] }) { return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-cDarkView"><h2 className="border-b px-5 py-4 font-semibold dark:border-slate-700">{title}</h2><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-800"><tr>{columns.map(([, label]) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y dark:divide-slate-800">{rows.length === 0 ? <tr><td colSpan={columns.length} className="p-6 text-center text-slate-400">No data for this period.</td></tr> : rows.map((row, index) => <tr key={row.id || row.user_id || index}>{columns.map(([key]) => <td key={key} className="px-4 py-3">{row[key] ?? "—"}</td>)}</tr>)}</tbody></table></div></section>; }
function Field({ label, children }) { return <label className="grid gap-1.5 text-sm font-medium"><span>{label}</span>{children}</label>; }
