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
    { path: 'ecommerce/bundles', page: 'EcommerceBundles', title: 'Bundles', permission: 'ecommerce-bundles' },
    { path: 'ecommerce/bundles/create', page: 'EcommerceBundleForm', title: 'Create Bundle', permission: 'ecommerce-products-create' },
    { path: 'ecommerce/bundles/:id/edit', page: 'EcommerceBundleForm', title: 'Edit Bundle', permission: 'ecommerce-products-edit' },
    { path: 'ecommerce/coupons', page: 'EcommerceCoupons', title: 'Coupons', permission: 'ecommerce-coupons' },
    { path: 'ecommerce/coupons/create', page: 'EcommerceCouponForm', title: 'Create Coupon', permission: 'ecommerce-coupons-create' },
    { path: 'ecommerce/coupons/:id/edit', page: 'EcommerceCouponForm', title: 'Edit Coupon', permission: 'ecommerce-coupons-edit' },
    { path: 'ecommerce/collections', page: 'EcommerceCollections', title: 'Product Collections', permission: 'ecommerce-collections' },
    { path: 'ecommerce/collections/create', page: 'EcommerceCollectionForm', title: 'Create Product Collection', permission: 'ecommerce-collections-create' },
    { path: 'ecommerce/collections/:id/edit', page: 'EcommerceCollectionForm', title: 'Edit Product Collection', permission: 'ecommerce-collections-edit' },
    {
        path: "ecommerce",
        page: "EcommerceDashboard",
        title: "Ecommerce Dashboard",
        permission: "ecommerce-dashboard",
    },
    {
        path: "ecommerce/brands",
        page: "EcommerceBrands",
        title: "Ecommerce Brands",
        permission: "ecommerce-brands",
    },
    {
        path: "ecommerce/products",
        page: "EcommerceProducts",
        title: "Ecommerce Products",
        permission: "ecommerce-products",
    },
    {
        path: "ecommerce/orders",
        page: "EcommerceOrders",
        title: "Ecommerce Orders",
    },
    {
        path: "ecommerce/orders/:id",
        page: "EcommerceOrderDetails",
        title: "Ecommerce Order Details",
    },
    {
        path: "ecommerce/products/create",
        page: "EcommerceProductForm",
        title: "Add Ecommerce Product",
        permission: "ecommerce-products-create",
    },
    {
        path: "ecommerce/products/:id/edit",
        page: "EcommerceProductForm",
        title: "Edit Ecommerce Product",
        permission: "ecommerce-products-edit",
    },
    {
        path: "ecommerce/attribute-sets",
        page: "EcommerceAttributeSets",
        title: "Ecommerce Attribute Sets",
        permission: "ecommerce-attribute-sets",
    },
    {
        path: "ecommerce/product-features",
        page: "EcommerceProductFeatures",
        title: "Ecommerce Product Features",
        permission: "ecommerce-product-features",
    },
    {
        path: "ecommerce/shipping",
        page: "EcommerceShipping",
        title: "Shipping",
        permission: "ecommerce-shipping",
    },
    {
        path: "ecommerce/couriers",
        page: "EcommerceCourierParcels",
        title: "Courier Parcels",
        permission: "ecommerce-couriers",
    },
    {
        path: "ecommerce/settings",
        page: "EcommerceSettings",
        title: "Ecommerce Settings",
        permission: "ecommerce-settings",
    },
    {
        path: 'ecommerce/orders/create',
        page: 'EcommerceOrderCreate',
        title: 'Create Ecommerce Order',
        permission: 'ecommerce-orders-create',
    },
];
