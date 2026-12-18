export default [
    {
        path: "orders",
        page: "CustomerOrders",
        label: "My orders",
        icon: "ShoppingBag",
        showInMenu: true,
        sortOrder: 30,
    },
    {
        path: "orders/:id",
        page: "CustomerOrderDetails",
        label: "Order details",
        showInMenu: false,
    },
    {
        path: "store-credit",
        page: "CustomerStoreCredit",
        label: "Store Credit",
        icon: "WalletCards",
        showInMenu: true,
        sortOrder: 40,
    },
];
