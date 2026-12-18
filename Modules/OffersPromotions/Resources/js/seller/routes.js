export default [
    {
        path: "/seller/offers",
        page: "SellerOffersWorkspace",
        permission: "seller-offers-view",
        props: {
            mode: "offers",
            title: "My Offers",
            description: "Create and manage special prices for products in your store.",
        },
    },
    {
        path: "/seller/promotions",
        page: "SellerCampaignPage",
        permission: "seller-promotions-view",
        props: {
            mode: "promotions",
            title: "My Promotions",
            description: "Manage seller-funded promotions for eligible products.",
        },
    },
    {
        path: "/seller/coupons",
        page: "SellerCouponsWorkspace",
        permission: "seller-coupons-view",
    },
    {
        path: "/seller/marketplace-campaigns",
        page: "SellerCampaignPage",
        permission: "seller-marketplace-campaigns-view",
        props: {
            mode: "marketplace",
            title: "Marketplace Campaigns",
            description: "Join marketplace campaigns and submit eligible products.",
        },
    },
];
