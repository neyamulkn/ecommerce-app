export default [
    {
        path: "conversations",
        page: "ConversationsDashboard",
        title: "Conversations Dashboard",
        permission: "conversations-dashboard",
    },
    {
        path: "conversations/inbox",
        page: "ConversationsInbox",
        title: "Inbox",
        permission: "conversations-inbox-list",
    },
    {
        path: "conversations/inbox/:conversationId",
        page: "ConversationsInbox",
        title: "Inbox",
        permission: "conversations-inbox-list",
    },
    {
        path: "conversations/contacts",
        page: "ConversationsContacts",
        title: "Contacts",
        permission: "conversations-contacts",
    },
    {
        path: "conversations/accounts",
        page: "ConversationsAccounts",
        title: "Channel Accounts",
        permission: "conversations-channels",
    },
    {
        path: "conversations/templates",
        page: "ConversationsTemplates",
        title: "Message Templates",
        permission: "conversations-templates",
    },
    {
        path: "conversations/automations",
        page: "ConversationsAutomations",
        title: "Conversation Automations",
        permission: "conversations-automations",
    },
    {
        path: "conversations/reports",
        page: "ConversationsReports",
        title: "Conversation Reports",
        permission: "conversations-reports",
    },
    {
        path: "conversations/settings",
        page: "ConversationsSettings",
        title: "Conversation Settings",
        permission: "conversations-settings",
    },
];
