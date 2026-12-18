import { BookOpen } from 'lucide-react';

export function InfoRow({ icon: Icon, label, value, mono = false, multiline = false }) {
    return (
        <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <Icon className="size-3.5" />
            </span>
            <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
                <p className={`mt-0.5 text-sm font-semibold text-slate-800 ${mono ? 'font-mono' : ''} ${multiline ? 'whitespace-pre-wrap break-words' : 'truncate'}`}>
                    {value || '—'}
                </p>
            </div>
        </div>
    );
}

export function DetailsSection({ title, description, children }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                {description ? <p className="mt-0.5 text-xs text-slate-400">{description}</p> : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
        </section>
    );
}

export function SummaryCard({ label, value, sub, icon: Icon, tone = 'slate' }) {
    const tones = {
        slate: 'bg-slate-50 text-slate-600 ring-slate-200',
        emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-200',
        blue: 'bg-blue-50 text-blue-600 ring-blue-200',
        red: 'bg-red-50 text-red-600 ring-red-200',
        amber: 'bg-amber-50 text-amber-600 ring-amber-200',
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{value ?? '—'}</p>
                    {sub ? <p className="mt-0.5 text-xs text-slate-400">{sub}</p> : null}
                </div>
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ${tones[tone]}`}>
                    <Icon className="size-4" />
                </span>
            </div>
        </div>
    );
}

export function EmptyState({ icon: Icon = BookOpen, title, desc }) {
    return (
        <div className="py-12 text-center">
            <Icon className="mx-auto mb-2 size-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-500">{title}</p>
            {desc ? <p className="mt-0.5 text-xs text-slate-400">{desc}</p> : null}
        </div>
    );
}