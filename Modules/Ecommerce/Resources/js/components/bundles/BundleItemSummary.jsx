export default function BundleItemSummary({ bundle }) {
    if (!bundle?.components?.length) return null;
    return (
        <details className="mt-2 text-xs text-slate-500">
            <summary className="cursor-pointer font-semibold">
                Included products (per bundle)
            </summary>
            <ul className="mt-2 space-y-1">
                {bundle.components.map((component) => (
                    <li key={component.id}>
                        {component.title} × {component.quantity}
                        {component.sku ? ` · ${component.sku}` : ""}
                    </li>
                ))}
            </ul>
        </details>
    );
}
