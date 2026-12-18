import { STORE_ICON_NAMES } from "@frontend/components/storefront/storeIcons";

export const sortOptions = [
    { value: "latest", label: "Newest first" },
    { value: "discount", label: "Biggest discount" },
    { value: "price_low", label: "Price: low to high" },
    { value: "price_high", label: "Price: high to low" },
    { value: "name", label: "Name A–Z" },
];

export const iconOptions = STORE_ICON_NAMES.map((name) => ({ value: name, label: name }));

export const categoryField = (name = "category", label = "Category slug") => ({
    name,
    label,
    placeholder: "e.g. ecommerce-electronics",
    help: "The category's slug (Products → Categories). Leave empty for every category.",
});
