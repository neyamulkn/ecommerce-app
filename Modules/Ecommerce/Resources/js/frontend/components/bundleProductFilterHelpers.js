export const defaultBundleFilters = { search: "", category: "", brand: "", minimum: "", maximum: "", inStock: false, selectedOnly: false, sort: "bundle" };

export function bundleChoiceInStock(choice) {
    if (!choice.manage_stock || choice.allow_backorders) return true;
    if (choice.variant_policy === "customer_choice" && choice.variants?.length) {
        return choice.variants.some((variant) => Number(variant.stock) > 0);
    }
    return Number(choice.available_quantity) > 0;
}

export function filterBundleChoices(choices, filters, quantities) {
    const search = filters.search.trim().toLowerCase();
    const filtered = choices.filter((choice) =>
        `${choice.title} ${choice.sku || ""}`.toLowerCase().includes(search)
        && (!filters.category || (choice.categories || []).some((category) => String(category.id) === filters.category))
        && (!filters.brand || choice.brand === filters.brand)
        && (!filters.inStock || bundleChoiceInStock(choice))
        && (!filters.selectedOnly || Number(quantities[choice.id]) > 0)
        && (filters.minimum === "" || Number(choice.unit_price) >= Number(filters.minimum))
        && (filters.maximum === "" || Number(choice.unit_price) <= Number(filters.maximum))
    );
    if (filters.sort === "price_low") filtered.sort((a, b) => Number(a.unit_price) - Number(b.unit_price));
    if (filters.sort === "price_high") filtered.sort((a, b) => Number(b.unit_price) - Number(a.unit_price));
    if (filters.sort === "name") filtered.sort((a, b) => a.title.localeCompare(b.title));
    return filtered;
}
