// The storefront's Tailwind sources: the public site, customer portal, themes, the page-builder widgets the site
// renders and the shared admin components the storefront reuses. Admin pages and seller screens are left out.
const base = require("./tailwind.config.cjs");

module.exports = {
    ...base,
    content: [
        "./resources/views/frontend.blade.php",
        "./resources/views/partials/**/*.blade.php",
        "./resources/js/frontend/**/*.{js,jsx}",
        "./resources/js/customer-portal/**/*.{js,jsx}",
        "./resources/js/shared/**/*.{js,jsx}",
        "./resources/js/components/**/*.{js,jsx}",
        "./resources/js/themes/**/*.{js,jsx,json}",
        "./resources/js/backend/{builder,helpers,modal,utils,lib,contexts,hooks}/**/*.{js,jsx}",
        "./resources/js/backend/components/{input,media,pagination,social,table,text-editor,ui,dropdown,finance}/**/*.{js,jsx}",
        "./resources/js/backend/components/{CommonTitle,Tooltip}*",
        "./Modules/*/Resources/js/{frontend,customer-portal,components,shared}/**/*.{js,jsx}",
        "./Modules/*/Resources/js/*.{js,jsx}",
        "./Addons/*/Resources/js/frontend/**/*.{js,jsx}",
    ],
};
