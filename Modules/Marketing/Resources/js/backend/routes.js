export default [
    { path: "marketing/subscribers", page: "MarketingSubscribers", title: "Newsletter Subscribers", permission: "marketing-subscribers" },
    {
        path: "marketing",
        page: "MarketingCampaigns",
        title: "Marketing Campaigns",
        permission: "marketing-campaigns",
    },
    {
        path: "marketing/campaigns",
        page: "MarketingCampaigns",
        title: "Marketing Campaigns",
        permission: "marketing-campaigns",
    },
    {
        path: "marketing/campaigns/new",
        page: "MarketingCampaignBuilder",
        title: "Create Marketing Campaign",
        permission: "marketing-campaigns-create",
    },
    {
        path: "marketing/campaigns/:campaignId/edit",
        page: "MarketingCampaignBuilder",
        title: "Edit Marketing Campaign",
        permission: "marketing-campaigns-edit",
    },
    {
        path: "marketing/audiences",
        page: "MarketingAudiences",
        title: "Marketing Audiences",
        permission: "marketing-audiences",
    },
    {
        path: "marketing/reports",
        page: "MarketingReports",
        title: "Campaign Reports",
        permission: "marketing-reports",
    },
    {
        path: "marketing/settings",
        page: "MarketingSettings",
        title: "Marketing Settings",
        permission: "marketing-settings",
    },
];
