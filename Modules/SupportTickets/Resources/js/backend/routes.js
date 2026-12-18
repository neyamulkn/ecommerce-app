export default [
    {
        path:       "support-tickets",
        page:       "SupportTicketDashboard",
        title: "Support Ticket Dashboard",
        permission: "support-tickets-dashboard",
    },
    {
        path:       "support-tickets/inbox",
        page:       "SupportTicketInbox",
        title: "Support Inbox",
        permission: "support-tickets-list",
    },
    {
        path:       "support-tickets/tickets",
        page:       "SupportTicketList",
        title: "Support Ticket List",
        permission: "support-tickets-list",
    },
    {
        path:       "support-tickets/tickets/:id/activity",
        page:       "SupportTicketActivity",
        title: "Support Ticket Activity",
        permission: "support-tickets-list",
    },
    {
        path:       "support-tickets/tickets/:id",
        page:       "SupportTicketDetails",
        title: "Support Ticket Details",
        permission: "support-tickets-list",
    },
    {
        path:       "support-tickets/my-tickets",
        page:       "SupportTicketMyTickets",
        title: "My Support Tickets",
        permission: "support-tickets-my",
    },
    {
        path:       "support-tickets/categories",
        page:       "SupportTicketCategories",
        title: "Support Ticket Categories",
        permission: "support-ticket-categories",
    },
    {
        path:       "support-tickets/reports",
        page:       "SupportTicketReports",
        title: "Support Ticket Reports",
        permission: "support-tickets-reports",
    },
    {
        path:       "support-tickets/settings",
        page:       "SupportTicketSettings",
        title: "Support Ticket Settings",
        permission: "support-tickets-settings",
    },
];
