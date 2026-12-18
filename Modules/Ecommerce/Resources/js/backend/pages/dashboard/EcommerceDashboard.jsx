import { BadgeCheck, FolderTree, Layers3, ListChecks, PackagePlus, PackageSearch, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";

const catalogAreas = [
    { title: "Add Product", description: "Create simple, variable or digital products", icon: PackagePlus, to: "/admin/ecommerce/products/create", count: "Static form preview" },
    { title: "Categories", description: "Shared hierarchy locked to Ecommerce", icon: FolderTree, to: "/admin/categories?module=ecommerce", count: "Module-scoped manager" },
    { title: "Brands", description: "Manufacturers and brand identities", icon: BadgeCheck, to: "/admin/ecommerce/brands", count: "5 preview records" },
    { title: "All Attributes", description: "Shared definitions locked to Ecommerce", icon: SlidersHorizontal, to: "/admin/attributes?module=ecommerce", count: "Module-scoped manager" },
    { title: "Attribute Sets", description: "Reusable templates by product type", icon: Layers3, to: "/admin/ecommerce/attribute-sets", count: "5 preview records" },
    { title: "Product Features", description: "Specifications, comparison and filters", icon: ListChecks, to: "/admin/ecommerce/product-features", count: "5 preview records" },
];

export default function EcommerceDashboard() {
    return (
        <div className="min-h-screen space-y-6 bg-slate-50 p-4 md:p-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start gap-4">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-cPrimary50 text-cPrimary600">
                        <PackageSearch size={23} />
                    </span>
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cPrimary600">Ecommerce foundation</p>
                        <h1 className="mt-1 text-2xl font-semibold text-slate-950">Catalog design workspace</h1>
                        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                            Review the static master-data pages first. After the design is approved, these screens will be connected to migrations, services and APIs before product creation begins.
                        </p>
                    </div>
                </div>
            </div>

            <div>
                <div className="mb-3">
                    <h2 className="text-lg font-semibold text-slate-900">Catalog master data</h2>
                    <p className="text-sm text-slate-500">Configure the reusable building blocks required by the future product form.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {catalogAreas.map((area) => {
                        const Icon = area.icon;

                        return (
                            <Link key={area.title} to={area.to} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-cPrimary300 hover:shadow-md">
                                <span className="flex size-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition group-hover:bg-cPrimary50 group-hover:text-cPrimary600">
                                    <Icon size={19} />
                                </span>
                                <h3 className="mt-4 font-semibold text-slate-900">{area.title}</h3>
                                <p className="mt-1 text-sm text-slate-500">{area.description}</p>
                                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">{area.count}</p>
                            </Link>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
