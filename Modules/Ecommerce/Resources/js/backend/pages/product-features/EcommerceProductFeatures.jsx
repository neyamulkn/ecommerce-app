import { ListChecks } from "lucide-react";

import CatalogStaticManager from "../../components/catalog/CatalogStaticManager";
import { productFeatureRows, statusField } from "../../components/catalog/catalogStaticData";

const columns = [
    {
        key: "name",
        label: "Feature",
        width: "240px",
        render: (row) => (
            <div>
                <p className="font-semibold text-slate-900">{row.name}</p>
                <p className="text-xs text-slate-400">{row.group}</p>
            </div>
        ),
    },
    { key: "input_type", label: "Value Type", width: "140px" },
    { key: "unit", label: "Unit", width: "110px" },
    { key: "filterable", label: "Filterable", width: "110px" },
    { key: "products", label: "Used by", width: "110px", className: "font-semibold" },
];

const formFields = [
    { name: "name", label: "Feature name", required: true },
    { name: "group", label: "Feature group", required: true },
    {
        name: "input_type",
        label: "Value type",
        type: "select",
        defaultValue: "Text",
        options: ["Text", "Number", "Boolean", "Select"].map((value) => ({ value, label: value })),
    },
    { name: "unit", label: "Unit", placeholder: "inch, mAh, kg" },
    {
        name: "filterable",
        label: "Use in storefront filters",
        type: "select",
        defaultValue: "No",
        options: ["Yes", "No"].map((value) => ({ value, label: value })),
    },
    statusField,
];

export default function EcommerceProductFeatures() {
    return (
        <CatalogStaticManager
            title="Product Features"
            description="Define non-variant technical specifications that power product details, comparison and storefront filters."
            icon={ListChecks}
            entityName="Product Feature"
            seedRows={productFeatureRows}
            columns={columns}
            formFields={formFields}
        />
    );
}
