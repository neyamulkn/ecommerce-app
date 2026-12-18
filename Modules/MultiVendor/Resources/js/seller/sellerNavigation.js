import { BarChart3, Boxes, MessageSquareText, Users } from "lucide-react";

export const sellerNavigation = [];

export const sellerPlaceholderRoutes = [
    {
        path: "/seller/inventory",
        title: "Inventory",
        description: "Track available, reserved and low stock across your products.",
        icon: Boxes,
        permission: "seller-inventory-view",
    },
    {
        path: "/seller/customers",
        title: "Customers",
        description: "View customers who placed orders with your store.",
        icon: Users,
        permission: "seller-customers-view",
    },
    {
        path: "/seller/reviews",
        title: "Reviews",
        description: "Read and respond to reviews on your products.",
        icon: MessageSquareText,
        permission: "seller-reviews-view",
    },
    {
        path: "/seller/reports",
        title: "Reports",
        description: "Understand sales, products and campaign performance.",
        icon: BarChart3,
        permission: "seller-reports-view",
    },
];
