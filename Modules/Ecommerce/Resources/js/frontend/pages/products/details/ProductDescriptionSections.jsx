export default function ProductDescriptionSections({ product }) {
    return (
        <section className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
                <h2 className="text-2xl font-black">Product description</h2>
                {product.description ? (
                    <div
                        className="prose prose-slate mt-5 max-w-none leading-7"
                        dangerouslySetInnerHTML={{ __html: product.description }}
                    />
                ) : (
                    <p className="mt-4 text-slate-500">No additional description is available.</p>
                )}
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
                <h2 className="text-2xl font-black">Specifications</h2>
                {(product.specifications || []).length ? (
                    <div className="mt-5 space-y-6">
                        {product.specifications.map((group, groupIndex) => (
                            <div key={`${group.name}-${groupIndex}`}>
                                <h3 className="font-bold text-slate-800">
                                    {group.name || "Details"}
                                </h3>
                                <dl className="mt-2 divide-y divide-slate-100">
                                    {(group.items || []).map((item, itemIndex) => (
                                        <div
                                            key={`${item.name}-${itemIndex}`}
                                            className="grid grid-cols-2 gap-3 py-2.5 text-sm"
                                        >
                                            <dt className="text-slate-500">{item.name}</dt>
                                            <dd className="font-semibold text-slate-800">
                                                {item.value}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="mt-4 text-slate-500">No specifications have been added.</p>
                )}
            </div>
        </section>
    );
}
