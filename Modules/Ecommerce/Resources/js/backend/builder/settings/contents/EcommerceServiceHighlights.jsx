import createContentEditor from "@backend/builder/settings/factory/createContentEditor";

import { iconOptions } from "./storefrontFieldOptions";

export default createContentEditor({
    collections: [{
        key: "items",
        title: "Highlights",
        itemLabel: "Highlight",
        getItemLabel: (item, index) => item?.title || `Highlight ${index + 1}`,
        defaultItem: { icon: "ShieldCheck", title: "New highlight", text: "" },
        fields: [
            { name: "icon", label: "Icon", type: "select", options: iconOptions },
            { name: "title", label: "Title" },
            { name: "text", label: "Text", type: "textarea" },
        ],
    }],
});
