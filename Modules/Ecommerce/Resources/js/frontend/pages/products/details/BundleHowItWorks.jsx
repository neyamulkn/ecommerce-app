export default function BundleHowItWorks({ requiredItems }) {
    const steps = <ol className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
        <li><strong className="text-blue-700">1. Choose</strong> — Pick {requiredItems} eligible items.</li>
        <li><strong className="text-blue-700">2. Customize</strong> — Choose size or colour where available.</li>
        <li><strong className="text-blue-700">3. Add bundle</strong> — All selected items are added together.</li>
    </ol>;
    return (
        <>
        <section className="hidden rounded-2xl border border-blue-100 bg-blue-50/60 p-4 xl:block"><h2 className="text-sm font-bold">How it works</h2>{steps}</section>
        <details className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 xl:hidden">
            <summary className="cursor-pointer text-sm font-bold text-slate-900">How it works</summary>
            {steps}
        </details>
        </>
    );
}
