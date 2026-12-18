import createContentEditor from "../factory/createContentEditor";

export default createContentEditor({
    fields: [{ name: "title", label: "Title (optional)" }],
    collections: [
        {
            key: "items",
            title: "Items",
            itemLabel: "Item",
            getItemLabel: (item, index) => {
                const label = String(item?.label || '').trim();
                return label && label !== 'New item' ? label : `Item ${index + 1}`;
            },
            addButtonPosition: "bottom",
            defaultItem: { media: { imageSource: "icon", image: "Sparkles" }, label: "New item", alt: "", link: "" },
            fields: [
                { name: "media", label: "Image / Icon", type: "media" },
                { name: "label", label: "Label (optional)" },
                { name: "link", label: "Link (optional)", type: "url" },
            ],
        },
    ],
});
