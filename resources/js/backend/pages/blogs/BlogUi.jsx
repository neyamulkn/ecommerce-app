import { ArrowLeft, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@backend/components/ui/button";

export const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";

export function BlogHeader({ eyebrow = "", title, subtitle, action, onAction, back = false }) {
    const navigate = useNavigate();
    return <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
            {back && <button type="button" title="Go back" onClick={() => navigate(-1)} className="mt-1 rounded-xl border border-slate-200 bg-white p-2 text-slate-600"><ArrowLeft size={18} /></button>}
            <div><p className="text-xs font-bold uppercase tracking-[.2em] text-indigo-600">{eyebrow}</p><h1 className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">{title}</h1><p className="mt-1 max-w-3xl text-sm text-slate-500">{subtitle}</p></div>
        </div>
        {action && <Button type="button" title={action} onClick={onAction} className="h-10 gap-2"><Plus size={16} />{action}</Button>}
    </header>;
}

export function Metric({ icon: Icon, label, value, note, tone = "bg-indigo-50 text-indigo-700" }) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"><div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={20} /></div><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">{value ?? "—"}</p>{note && <p className="mt-1 text-xs text-slate-400">{note}</p>}</div>;
}

const statusTone = { published: "bg-emerald-50 text-emerald-700", scheduled: "bg-sky-50 text-sky-700", review: "bg-amber-50 text-amber-700", draft: "bg-slate-100 text-slate-600", archived: "bg-violet-50 text-violet-700", approved: "bg-emerald-50 text-emerald-700", pending: "bg-amber-50 text-amber-700", spam: "bg-rose-50 text-rose-700", rejected: "bg-slate-100 text-slate-600" };
export function StatusBadge({ value }) { return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusTone[value] || statusTone.draft}`}>{value}</span>; }

export function EmptyState({ title, message }) { return <div className="flex flex-col items-center py-12 text-center"><div className="mb-3 h-12 w-12 rounded-2xl bg-indigo-50" /><p className="font-semibold text-slate-800">{title}</p><p className="mt-1 text-sm text-slate-500">{message}</p></div>; }
