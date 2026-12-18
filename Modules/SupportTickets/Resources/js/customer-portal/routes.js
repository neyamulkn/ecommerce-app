export default [
    {
        path: "support-tickets",
        page: "SupportTickets",
        label: "Support tickets",
        icon: "LifeBuoy",
        sortOrder: 40,
        showInMenu: true,
    },
    {
        path: "support-tickets/:ticketId",
        page: "SupportTicketDetails",
        label: "Ticket details",
        showInMenu: false,
    },
];
