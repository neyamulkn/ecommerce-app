export default [
    {
        path: "/products",
        page: "products/ProductListPage",
    },
    {
        path: "/products/:slug",
        page: "products/details/ProductDetailsPage",
    },
    {
        path: "/cart",
        page: "cart/CartPage",
    },
    {
        path: "/checkout",
        page: "checkout/CheckoutPage",
    },
    {
        path: "/order-payment/:token",
        page: "checkout/OrderPaymentPage",
    },
];
