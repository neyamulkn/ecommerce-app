import createContentEditor from "@backend/builder/settings/factory/createContentEditor";

import { categoryField } from "./storefrontFieldOptions";

export default createContentEditor({
    fields: [
        { name: "title", label: "Title" },
        { name: "subtitle", label: "Subtitle" },
        { name: "linkText", label: "Link text" },
        { name: "linkUrl", label: "Link", type: "url" },
        { name: "featuredBadge", label: "Badge", group: "Featured banner" },
        { name: "featuredTitle", label: "Title", group: "Featured banner", help: "Leave empty to hide the banner." },
        { name: "featuredText", label: "Text", type: "textarea", group: "Featured banner" },
        { name: "featuredTags", label: "Tags (comma separated)", group: "Featured banner" },
        { name: "featuredPriceLabel", label: "Price label", group: "Featured banner" },
        { name: "featuredPrice", label: "Price text", group: "Featured banner" },
        { name: "featuredLink", label: "Link", type: "url", group: "Featured banner" },
    ],
    collections: [{
        key: "hubs",
        title: "Category cards (up to 3)",
        itemLabel: "Card",
        maxItems: 3,
        getItemLabel: (item, index) => item?.title || `Card ${index + 1}`,
        defaultItem: { title: "New category", category: "", linkText: "" },
        fields: [{ name: "title", label: "Title" }, categoryField(), { name: "linkText", label: "Link text" }],
    }],
});
