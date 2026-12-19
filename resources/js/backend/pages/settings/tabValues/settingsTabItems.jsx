import {
    BellRing,
    CalendarClock,
    ChartNoAxesCombined,
    Cog,
    Coins,
    DatabaseBackup,
    DatabaseZap,
    Download,
    ImageIcon,
    Languages,
    LayoutTemplate,
    ListRestart,
    MessagesSquare,
    Palette,
    WalletCards,
    Radio,
    Search,
    SlidersHorizontal,
    Wrench,
    UserRoundCog,
} from "lucide-react";
import { lazy, Suspense } from "react";

import AnalyticsSettings from "./AnalyticsSettings";
import BackupManager from "./BackupManager";
import BrandingSettings from "./Branding";
import CacheManagement from "./CacheManagement";
import CommunicationSettings from "./communication/CommunicationSettings";
import NotificationSettings from "./communication/NotificationSettings";
import CurrencySettings from "./CurrencySettings";
import CustomerPortalSettings from "./CustomerPortalSettings";
import GeneralSettings from "./General";
import GlobalOptions from "./GlobalOptions";
import GlobalSeoSettings from "./GlobalSeoSettings";
import HeaderFooterSettings from "./HeaderFooterSettings";
import InboxAppearanceSettings from "./InboxAppearanceSettings";
import MaintenancePage from "./MaintenancePage";
import MediaSetting from "./MediaSetting";
import PaymentMethodsSettings from "./PaymentMethodsSettings";
import RealtimeSettings from "./Realtime";
import SchedulerSettings from "./SchedulerSettings";
import SystemUpdate from "./SystemUpdate";
import ThemeSettings from "./Themes";
import TranslationSettings from "./TranslationSettings";

const QueueSettings = lazy(() => import("./queue/QueueSettings"));

/*
 * Tabs with `themeTab` belong to the public website's look and live on the Theme Settings page
 * (Website & CMS → Theme Settings, /theme-settings?tab=<themeTab>), not in General Settings.
 */
export const settingsTabItems = [
    {
        name: "GENERAL",
        label: "General",
        icon: Cog,
        desc: "Manage company identity, contact details, and regional preferences.",
        component: <GeneralSettings />,
    },
    {
        name: "Logo & BRANDING",
        label: "Logo & Branding",
        icon: ImageIcon,
        desc: "Manage logos, favicon, app icon, and document/email brand assets.",
        component: <BrandingSettings />,
    },
    {
        name: "CUSTOMER_PORTAL",
        label: "Customer Portal",
        icon: UserRoundCog,
        desc: "Manage customer access, account settings, preferences, and portal experience.",
        component: <CustomerPortalSettings />,
    },
    {
        name: "Business Options",
        label: "Business Options",
        icon: SlidersHorizontal,
        desc: "Manage reusable order sources, customer types, statuses, priorities, and tags.",
        component: <GlobalOptions />,
    },
    {
        name: "PAYMENT_METHODS",
        label: "Payment Methods",
        icon: WalletCards,
        desc: "Control methods available for receiving money and making payments.",
        component: <PaymentMethodsSettings />,
    },
    {
        name: "CURRENCIES",
        label: "Currencies",
        icon: Coins,
        desc: "Manage currency symbols, precision, and the exchange-rate reference.",
        component: <CurrencySettings />,
    },
    {
        name: "COMMUNICATION",
        label: "Email & SMS",
        icon: MessagesSquare,
        desc: "Set up the email, SMS and WhatsApp accounts the shop sends from.",
        component: <CommunicationSettings />,
    },
    {
        name: "NOTIFICATIONS",
        label: "Notifications",
        icon: BellRing,
        desc: "Choose when notifications are sent and manage their email templates.",
        component: <NotificationSettings />,
    },
    {
        name: "INBOX_APPEARANCE",
        label: "Inbox Appearance",
        icon: MessagesSquare,
        desc: "Set shared conversation colors, density, and message details for every Inbox surface.",
        component: <InboxAppearanceSettings />,
    },
    {
        name: "TRANSLATION",
        label: "Translation",
        icon: Languages,
        desc: "Manage multi-language content and translation service providers.",
        component: <TranslationSettings />,
    },
    {
        name: "THEMES",
        label: "Theme",
        themeTab: "theme",
        icon: Palette,
        desc: "Customize brand colors, typography, spacing, and visual appearance.",
        component: <ThemeSettings />,
    },
    {
        name: "HEADERFOOTER",
        label: "Header & Footer",
        themeTab: "header-footer",
        icon: LayoutTemplate,
        desc: "Configure navigation menus and structural layout blocks.",
        component: <HeaderFooterSettings />,
    },
    {
        name: "MEDIA SETTINGS",
        label: "Media",
        icon: ImageIcon,
        desc: "Organize image uploads, storage, and digital assets.",
        component: <MediaSetting />,
    },
    {
        name: "SEO Settings",
        label: "SEO",
        themeTab: "seo",
        icon: Search,
        desc: "Optimize meta tags to improve search engine visibility.",
        component: <GlobalSeoSettings />,
    },
    {
        name: "ANALYTICS",
        label: "Analytics",
        icon: ChartNoAxesCombined,
        desc: "Configure public website traffic and visitor analytics.",
        component: <AnalyticsSettings />,
    },
    // {
    //     name: "SECURITY",
    //     label: "Security",
    //     icon: ShieldCheck,
    //     desc: "2FA, password policy, session management, IP access control and audit logging.",
    //     component: <SecuritySettings />,
    // },
    {
        name: "REALTIME",
        label: "Realtime",
        icon: Radio,
        desc: "Manage the site-wide WebSocket provider for live updates.",
        component: <RealtimeSettings />,
    },
    {
        name: "SCHEDULER",
        label: "Scheduled Tasks",
        icon: CalendarClock,
        desc: "Monitor and configure the server scheduler for timed system tasks.",
        component: <SchedulerSettings />,
    },
    {
        name: "QUEUE",
        label: "Queue & Cron Jobs",
        icon: ListRestart,
        permission: "queue-manager",
        desc: "Monitor queued jobs, configure workers, and retry failed tasks.",
        component: <Suspense fallback={<div role="status" className="p-4 text-sm text-settings-subtle">Loading background jobs...</div>}><QueueSettings /></Suspense>,
    },
    {
        name: "CACHE",
        label: "Cache Management",
        icon: DatabaseZap,
        desc: "Monitor the server-managed cache provider and safely refresh cached data.",
        component: <CacheManagement />,
    },
    {
        name: "MAINTENANCE",
        label: "Maintenance",
        icon: Wrench,
        desc: "Toggle downtime mode and update system-wide notices.",
        component: <MaintenancePage />,
    },
    {
        name: "backup-manager",
        label: "Backup Manager",
        icon: DatabaseBackup,
        desc: "Manage system backups, restore & history.",
        component: <BackupManager />,
    },
    {
        name: "system-update",
        label: "License & Updates",
        icon: Download,
        desc: "License access, system updates, and update history.",
        component: <SystemUpdate />,
    },
];
