export const brandRows = [
    { id: 1, name: "Samsung", slug: "samsung", country: "South Korea", website: "samsung.com", products: 54, status: "active" },
    { id: 2, name: "Apple", slug: "apple", country: "United States", website: "apple.com", products: 31, status: "active" },
    { id: 3, name: "Aarong", slug: "aarong", country: "Bangladesh", website: "aarong.com", products: 76, status: "active" },
    { id: 4, name: "Walton", slug: "walton", country: "Bangladesh", website: "waltonbd.com", products: 42, status: "active" },
    { id: 5, name: "Demo Legacy Brand", slug: "demo-legacy-brand", country: "Bangladesh", website: "", products: 0, status: "inactive" },
];

export const attributeSetRows = [
    { id: 1, name: "Smartphone", code: "smartphone", attributes: ["Color", "Storage", "RAM"], applies_to: "Electronics / Smartphones", products: 64, status: "active" },
    { id: 2, name: "Fashion Apparel", code: "fashion_apparel", attributes: ["Color", "Size", "Material"], applies_to: "Fashion", products: 142, status: "active" },
    { id: 3, name: "Laptop", code: "laptop", attributes: ["Color", "RAM", "Storage", "Processor"], applies_to: "Electronics / Computers", products: 27, status: "active" },
    { id: 4, name: "Books", code: "books", attributes: ["Format", "Language", "Edition"], applies_to: "Books", products: 53, status: "active" },
    { id: 5, name: "Archived Furniture", code: "archived_furniture", attributes: ["Material", "Finish"], applies_to: "Home & Living", products: 0, status: "inactive" },
];

export const productFeatureRows = [
    { id: 1, name: "Display Size", group: "Display", input_type: "Number", unit: "inch", filterable: "Yes", products: 72, status: "active" },
    { id: 2, name: "Battery Capacity", group: "Battery", input_type: "Number", unit: "mAh", filterable: "Yes", products: 64, status: "active" },
    { id: 3, name: "Warranty", group: "General", input_type: "Text", unit: "month", filterable: "No", products: 121, status: "active" },
    { id: 4, name: "Camera Resolution", group: "Camera", input_type: "Number", unit: "MP", filterable: "Yes", products: 48, status: "active" },
    { id: 5, name: "Legacy Certification", group: "Compliance", input_type: "Text", unit: "", filterable: "No", products: 0, status: "inactive" },
];

export const statusField = {
    name: "status",
    label: "Status",
    type: "select",
    defaultValue: "active",
    options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
    ],
};
