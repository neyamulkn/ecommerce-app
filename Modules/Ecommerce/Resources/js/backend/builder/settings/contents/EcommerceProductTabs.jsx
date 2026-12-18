import createContentEditor from "@backend/builder/settings/factory/createContentEditor";

import { categoryField, sortOptions } from "./storefrontFieldOptions";

export default createContentEditor({
    fields: [
        { name: "title", label: "Title" },
        { name: "badge", label: "Badge" },
        { name: "subtitle", label: "Subtitle" },
        { name: "perPage", label: "Products per load", type: "number", min: 4, max: 48 },
        { name: "columns", label: "Columns on wide screens", type: "select", options: [{ value: "4", label: "4" }, { value: "5", label: "5" }, { value: "6", label: "6" }] },
        { name: "loadMoreText", label: "Load more button" },
    ],
    collections: [{
        key: "tabs",
        title: "Tabs",
        itemLabel: "Tab",
        getItemLabel: (item, index) => item?.label || `Tab ${index + 1}`,
        defaultItem: { label: "New tab", sort: "latest", category: "", onSale: false, featured: false },
        fields: [
            { name: "label", label: "Label" },
            { name: "sort", label: "Order", type: "select", options: sortOptions },
            categoryField(),
            { name: "onSale", label: "Only products on sale", type: "switch" },
            { name: "featured", label: "Only featured products", type: "switch" },
        ],
    }],
});
