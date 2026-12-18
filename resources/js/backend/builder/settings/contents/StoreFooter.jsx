import createContentEditor from "../factory/createContentEditor";

const socialNetworks = ["facebook", "instagram", "youtube", "x", "linkedin", "tiktok"].map((value) => ({ value, label: value === "x" ? "X (Twitter)" : value[0].toUpperCase() + value.slice(1) }));

export default createContentEditor({
    fields: [
        { name: "newsletterEyebrow", label: "Label", group: "Newsletter" },
        { name: "newsletterTitle", label: "Title", group: "Newsletter", help: "Leave empty to hide the newsletter band." },
        { name: "newsletterText", label: "Text", group: "Newsletter" },
        { name: "newsletterPlaceholder", label: "Email placeholder", group: "Newsletter" },
        { name: "newsletterButton", label: "Button text", group: "Newsletter" },
        { name: "newsletterSuccess", label: "Thank-you message", group: "Newsletter" },
        { name: "appTitle", label: "Title", group: "App", help: "Leave empty to hide the app block." },
        { name: "appText", label: "Text", type: "textarea", group: "App" },
        { name: "appBadge", label: "Badge text", group: "App" },
        { name: "appRating", label: "Rating text", group: "App" },
        { name: "appLink", label: "Link", type: "url", group: "App" },
        { name: "socialTitle", label: "Title", group: "Contact & social" },
        { name: "hotlineLabel", label: "Phone label", group: "Contact & social" },
        { name: "hotline", label: "Phone", group: "Contact & social" },
        { name: "email", label: "Email", group: "Contact & social" },
        { name: "copyright", label: "Copyright", group: "Bottom bar", help: "{year} becomes the current year." },
        { name: "bottomMenu", label: "Bottom links", type: "menu", group: "Bottom bar" },
        { name: "paymentLabels", label: "Payment methods (comma separated)", group: "Bottom bar" },
    ],
    collections: [
        {
            key: "columns",
            title: "Link columns",
            itemLabel: "Column",
            maxItems: 4,
            group: "Link columns",
            getItemLabel: (item, index) => item?.title || `Column ${index + 1}`,
            defaultItem: { title: "Links", menu: "" },
            fields: [{ name: "title", label: "Title" }, { name: "menu", label: "Menu", type: "menu" }],
        },
        {
            key: "socials",
            title: "Social links",
            itemLabel: "Link",
            group: "Contact & social",
            getItemLabel: (item, index) => item?.network || `Link ${index + 1}`,
            defaultItem: { network: "facebook", url: "" },
            fields: [{ name: "network", label: "Network", type: "select", options: socialNetworks }, { name: "url", label: "URL", type: "url" }],
        },
    ],
    groupOrder: ["Newsletter", "Link columns", "App", "Contact & social", "Bottom bar"],
});
