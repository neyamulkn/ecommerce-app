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
        path: "offers-promotions",
        page: "OffersPromotionsDashboard",
        title: "Offers & Promotions",
        permission: "offers-promotions-dashboard",
    },
    {
        path: "offers-promotions/offers",
        page: "Offers",
        title: "Offers",
        permission: "offers-promotions-offers",
    },
    {
        path: "offers-promotions/offers/create",
        page: "OfferForm",
        title: "Create Offer",
        permission: "offers-promotions-offers-create",
    },
    {
        path: "offers-promotions/offers/:id",
        page: "OfferDetails",
        title: "Offer Details",
        permission: "offers-promotions-offers",
    },
    {
        path: "offers-promotions/offers/:id/edit",
        page: "OfferForm",
        title: "Edit Offer",
        permission: "offers-promotions-offers-edit",
    },
    {
        path: "offers-promotions/offers/:id/products",
        page: "OfferProductEntries",
        title: "Offer Products",
        permission: "offers-promotions-offers-edit",
    },
];
