/**
 * Backend route registry for this module.
 *
 * `path` is relative to `/admin`, `page` must match a component exported
 * from `Resources/js/backend/pages`, `title` controls the browser tab, and
 * `permission` is enforced before the page renders.
 *
 * Add one explicit object per page; do not derive titles from URL slugs.
 */
export default [
    {
        path: "multi-vendor/sellers",
        page: "MultiVendorSellers",
        title: "Sellers",
        permission: "multi-vendor-sellers",
    },
    {
        path: "multi-vendor/sellers/create",
        page: "MultiVendorSellerForm",
        title: "Create Seller",
        permission: "multi-vendor-sellers-create",
    },
    {
        path: "multi-vendor/sellers/:id/profile",
        page: "MultiVendorSellerProfile",
        title: "Seller Profile",
        permission: "multi-vendor-sellers",
    },
    {
        path: "multi-vendor/sellers/:id/edit",
        page: "MultiVendorSellerForm",
        title: "Edit Seller",
        permission: "multi-vendor-sellers-edit",
    },
    {
        path: "multi-vendor/finance",
        page: "MultiVendorFinance",
        title: "Seller Finance",
        permission: "multi-vendor-finance",
    },
    {
        path: "multi-vendor/settings",
        page: "MultiVendorSettings",
        title: "Seller Portal Settings",
        permission: "multi-vendor-settings",
    },
];
