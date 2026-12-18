import { BadgeCheck } from "lucide-react";

import CatalogStaticManager from "../../components/catalog/CatalogStaticManager";
import { brandRows, statusField } from "../../components/catalog/catalogStaticData";

const columns = [
    {
        key: "name",
        label: "Brand",
        width: "250px",
        render: (row) => (
            <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-lg bg-indigo-50 font-bold text-indigo-700">{row.name.slice(0, 1)}</span>
                <div>
                    <p className="font-semibold text-slate-900">{row.name}</p>
                    <p className="text-xs text-slate-400">/{row.slug}</p>
                </div>
            </div>
        ),
    },
    { key: "country", label: "Origin", width: "170px" },
    { key: "website", label: "Website", width: "190px" },
    { key: "products", label: "Products", width: "110px", className: "font-semibold" },
];

const formFields = [
    { name: "name", label: "Brand name", required: true },
    { name: "slug", label: "Slug", required: true },
    { name: "country", label: "Country of origin" },
    { name: "website", label: "Website", placeholder: "example.com" },
    statusField,
];

export default function EcommerceBrands() {
    return (
        <CatalogStaticManager
            title="Brands"
            description="Manage reusable manufacturer and brand identities for product discovery, filters and merchandising."
            icon={BadgeCheck}
            entityName="Brand"
            seedRows={brandRows}
            columns={columns}
            formFields={formFields}
        />
    );
}
