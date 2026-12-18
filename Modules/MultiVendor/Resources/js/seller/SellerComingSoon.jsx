export default function SellerComingSoon({ title, description, icon: Icon }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="flex size-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <Icon className="size-6" />
            </div>
            <h1 className="mt-5 text-2xl font-bold text-slate-950">{title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>
            <p className="mt-5 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                Coming in the next implementation phase
            </p>
        </section>
    );
}
