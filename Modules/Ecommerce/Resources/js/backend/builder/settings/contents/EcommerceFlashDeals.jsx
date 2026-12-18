import createContentEditor from "@backend/builder/settings/factory/createContentEditor";

import { categoryField } from "./storefrontFieldOptions";

export default createContentEditor({
    fields: [
        { name: "title", label: "Title" },
        { name: "badge", label: "Badge" },
        { name: "subtitle", label: "Subtitle" },
        { name: "countdownLabel", label: "Countdown label" },
        { name: "endsAt", label: "Deal ends", type: "datetime-local", help: "In the business timezone (Settings). Empty or past: the countdown runs to midnight every day." },
        { name: "limit", label: "Products", type: "number", min: 2, max: 12, help: "Products on sale, biggest discount first." },
        categoryField(),
        { name: "linkText", label: "Link text" },
        { name: "linkUrl", label: "Link", type: "url" },
    ],
});
