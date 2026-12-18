export const inputClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-400';

export default function CreateOrderSection({ icon: Icon, title, description, action, children }) {
    return (
        <section className={'overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm'}>
            <header className={'flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4'}>
                <div className={'flex min-w-0 items-start gap-3'}>
                    {Icon ? (
                        <span className={'mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600'}>
                            <Icon size={18} />
                        </span>
                    ) : null}
                    <div>
                        <h2 className={'font-semibold text-slate-900'}>{title}</h2>
                        {description ? <p className={'mt-0.5 text-sm text-slate-500'}>{description}</p> : null}
                    </div>
                </div>
                {action}
            </header>
            <div className={'p-5'}>{children}</div>
        </section>
    );
}

export function Field({ label, required = false, error, children, className = '' }) {
    return (
        <label className={'block ' + className}>
            <span className={'mb-1.5 block text-sm font-medium text-slate-700'}>
                {label}{required ? <span className={'ml-1 text-rose-500'}>*</span> : null}
            </span>
            {children}
            {error ? <span className={'mt-1 block text-xs text-rose-600'}>{error}</span> : null}
        </label>
    );
}
