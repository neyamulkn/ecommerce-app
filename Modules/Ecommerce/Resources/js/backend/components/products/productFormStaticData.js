export const productBrands = ["Apple", "Samsung", "Nike", "Adidas", "Walton", "No Brand"];
export const productConditions = [
    { value: "new", label: "New" },
    { value: "refurbished", label: "Refurbished" },
    { value: "used", label: "Used" },
];

export const warrantyProfiles = [
    { value: "none", label: "No warranty" },
    { value: "seller-7-days", label: "7-day seller replacement" },
    { value: "seller-6-months", label: "6-month seller warranty" },
    { value: "manufacturer-1-year", label: "1-year manufacturer warranty" },
];

export const returnProfiles = [
    { value: "store-default", label: "Use store return window" },
    { value: "non-returnable", label: "Non-returnable" },
    { value: "7-days", label: "7-day return" },
    { value: "14-days", label: "14-day easy return" },
    { value: "30-days", label: "30-day return" },
];

export const cancellationPolicies = [
    { value: "standard", label: "Allow cancellation before fulfillment" },
    { value: "final-sale", label: "Final sale — customer cannot cancel" },
];

export const shippingClasses = ["Standard", "Lightweight", "Bulky", "Fragile", "Battery / restricted"];
export const variationAttributes = [
    {
        id: "color",
        name: "Color",
        options: [
            { id: "red", name: "Red", color: "#ef4444" },
            { id: "blue", name: "Blue", color: "#2563eb" },
            { id: "black", name: "Black", color: "#111827" },
            { id: "white", name: "White", color: "#94a3b8" },
        ],
    },
    { id: "size", name: "Size", options: ["S", "M", "L", "XL"].map((name) => ({ id: name.toLowerCase(), name })) },
    { id: "material", name: "Material", options: ["Cotton", "Leather", "Polyester", "Linen"].map((name) => ({ id: name.toLowerCase(), name })) },
    { id: "storage", name: "Storage", options: ["64 GB", "128 GB", "256 GB", "512 GB"].map((name) => ({ id: name.toLowerCase().replace(/\s+/g, "-"), name })) },
    { id: "style", name: "Style", options: ["Classic", "Modern", "Premium"].map((name) => ({ id: name.toLowerCase(), name })) },
];
