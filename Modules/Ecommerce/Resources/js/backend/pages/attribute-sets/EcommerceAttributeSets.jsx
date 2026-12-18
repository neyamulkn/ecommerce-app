import { Layers3 } from "lucide-react";

import CatalogStaticManager, { ChipList } from "../../components/catalog/CatalogStaticManager";
import { attributeSetRows, statusField } from "../../components/catalog/catalogStaticData";

const columns = [
    {
        key: "name",
        label: "Attribute Set",
        width: "220px",
        render: (row) => (
            <div>
                <p className="font-semibold text-slate-900">{row.name}</p>
                <p className="font-mono text-xs text-slate-400">{row.code}</p>
            </div>
        ),
    },
    { key: "attributes", label: "Attributes", minWidth: "300px", render: (row) => <ChipList values={row.attributes} /> },
    { key: "applies_to", label: "Applies To", width: "220px" },
    { key: "products", label: "Products", width: "110px", className: "font-semibold" },
];

const formFields = [
    { name: "name", label: "Attribute set name", required: true },
    { name: "code", label: "Set code", required: true },
    { name: "attributes", label: "Attributes", type: "tags", placeholder: "Color, Size, Material" },
    { name: "applies_to", label: "Applies to", placeholder: "Fashion / Apparel" },
    statusField,
];

export default function EcommerceAttributeSets() {
    return (
        <CatalogStaticManager
            title="Attribute Sets"
            description="Bundle related attributes into reusable templates for different product types and categories."
            icon={Layers3}
            entityName="Attribute Set"
            seedRows={attributeSetRows}
            columns={columns}
            formFields={formFields}
        />
    );
}
