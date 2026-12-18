import { lazy } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";

import { getRuntimeDetailsBuilder } from "@/package-loader/packageRegistry";

import { loadWidgetGroups } from "@backend/builder/utils/widgetRegistryLoader";
import PageTitle from "@backend/components/PageTitle";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import AdminLayout from "@backend/layouts/AdminLayout";
import { ROUTES } from "@backend/lib/routes";
import {
    packageFullscreenRouteElements,
    packageRouteElements,
} from "@backend/package-manager/routes";
import Dashboard from "@backend/pages/Dashboard/index.jsx";
import Forbidden from "@backend/pages/Forbidden";
import AuthRoute from "@backend/router/AuthRoute";
import GuestRoute from "@backend/router/GuestRoute";
import PermissionRoute from "@backend/router/PermissionRoute";

const AttributeManager = lazy(() => import("@backend/pages/attributes/AttributeManager"));
const AttributeOptionManager = lazy(
    () => import("@backend/pages/attributes/AttributeOptionManager")
);
const CategoryManager = lazy(() => import("@backend/pages/CategoryManager"));
const InboxPage = lazy(() => import("@backend/pages/inbox/InboxPage"));
const CustomForm = lazy(() => import("@backend/pages/CustomForm"));
const DetailsTemplateList = lazy(
    () => import("@backend/pages/details-templates/DetailsTemplateList")
);
const FeatureManager = lazy(() => import("@backend/pages/features/FeatureManager"));
const FeatureOptionManager = lazy(() => import("@backend/pages/features/FeatureOptionManager"));
const Languages = lazy(() => import("@backend/pages/language/Languages"));
const ThemeManager = lazy(() => import("@backend/pages/themes/ThemeManager"));
const LocationManager = lazy(() => import("@backend/pages/LocationManager"));
const Login = lazy(() => import("@backend/pages/auth/Login"));
const PasswordRecovery = lazy(() => import("@backend/pages/auth/PasswordRecovery"));
const MediaManager = lazy(() => import("@backend/pages/media/MediaManager"));
const MenuBuilder = lazy(() => import("@backend/pages/menu/MenuBuilder"));
const NotFound = lazy(() => import("@backend/pages/NotFound"));
const NotificationCenter = lazy(() => import("@backend/pages/notifications/NotificationCenter"));
// The Page Builder's own runtime packages (e.g. an active theme's module widget
// overrides) load lazily on demand rather than with the main backend bundle. They must
// finish registering before PageBuilder's own modules (widget list, settings/section
// resolvers) evaluate and read the runtime package registry, so the packages are
// preloaded here as part of the lazy import itself instead of inside PageBuilder.
const PageBuilder = lazy(() =>
    loadWidgetGroups()
        .catch(() => {})
        .then(() => import("@backend/builder/PageBuilder"))
);
const DetailsTemplateBuilder = lazy(() =>
    loadWidgetGroups()
        .catch(() => {})
        .then(() => import("@backend/pages/details-templates/DetailsTemplateBuilder"))
);
const PageCreate = lazy(() => import("@backend/pages/PageCreate"));
const PageEdit = lazy(() => import("@backend/pages/PageEdit"));
const PageList = lazy(() => import("@backend/pages/PageList"));
const RoleList = lazy(() => import("@backend/pages/role/RoleList"));
const ReviewList = lazy(() => import("@backend/pages/reviews/ReviewList"));
const TeamList = lazy(() => import("@backend/pages/team/TeamList"));
const SettingPage = lazy(() => import("@backend/pages/settings/SettingPage"));
const ThemeSettingsPage = lazy(() => import("@backend/pages/settings/ThemeSettingsPage"));
const ShortLinks = lazy(() => import("@backend/pages/short-links/ShortLinks"));
const Translations = lazy(() => import("@backend/pages/language/Translations"));
const CustomerList = lazy(() => import("@backend/pages/customers/CustomerList"));
const CustomerProfile = lazy(() => import("@backend/pages/customers/CustomerProfile"));
const CustomerAudiences = lazy(() => import("@backend/pages/customers/CustomerAudiences"));
const UserList = lazy(() => import("@backend/pages/user/UserList"));
const UserProfile = lazy(() => import("@backend/pages/user/UserProfile"));

function DashboardEntry() {
    const can = useCan();

    return can("admin") ? <Dashboard /> : <Navigate to={ROUTES.profile} replace />;
}

function ProfileRoute() {
    const { id } = useParams();
    const { user } = useAuth();
    const can = useCan();
    const isOwnProfile = !id || String(id) === String(user?.id);

    if (!isOwnProfile && !can("user-list")) {
        return <Forbidden />;
    }

    return <UserProfile self={isOwnProfile} />;
}

function DetailsTemplateBuilderAccess() {
    const { context, source } = useParams();
    const detailsBuilder = getRuntimeDetailsBuilder(context);
    const hasSelectedSource = Boolean(source);
    const permission =
        hasSelectedSource && detailsBuilder?.permission
            ? ["details-templates", detailsBuilder.permission]
            : "details-templates";

    return (
        <PermissionRoute permission={permission}>
            <>
                <PageTitle>Template Builder</PageTitle>
                <DetailsTemplateBuilder />
            </>
        </PermissionRoute>
    );
}

const InvoiceDashboard = lazy(() => import("@/backend/pages/invoice/Invoices"));
const InvoiceDetails = lazy(() => import("@/backend/pages/invoice/InvoiceDetails"));
const InvoiceForm = lazy(() => import("@/backend/pages/invoice/InvoiceForm"));
const Quotations = lazy(() => import("@/backend/pages/quotations/Quotations"));
const QuotationForm = lazy(() => import("@/backend/pages/quotations/QuotationForm"));
const QuotationDetails = lazy(() => import("@/backend/pages/quotations/QuotationDetails"));
const Proposals = lazy(() => import("@/backend/pages/proposals/Proposals"));
const ProposalForm = lazy(() => import("@/backend/pages/proposals/ProposalForm"));
const ProposalDetails = lazy(() => import("@/backend/pages/proposals/ProposalDetails"));

const TestimonialList = lazy(() => import("@backend/pages/testimonial/TestimonialList"));
const FaqList = lazy(() => import("@backend/pages/faq/FaqList"));

const AccountsDashboard = lazy(() => import("@backend/pages/accounts/AccountsDashboard"));
const PaymentTransactions = lazy(() => import("@backend/pages/accounts/PaymentTransactions"));
const Refunds = lazy(() => import("@backend/pages/accounts/Refunds"));
const Expenses = lazy(() => import("@/backend/pages/accounts/expense/Expenses"));
const ExpenseFormPage = lazy(() => import("@/backend/pages/accounts/expense/ExpenseFormPage"));
const ExpenseDetails = lazy(() => import("@/backend/pages/accounts/expense/ExpenseDetails"));
const ExpenseCategories = lazy(() => import("@/backend/pages/accounts/expense/ExpenseCategories"));
const Suppliers = lazy(() => import("@backend/pages/accounts/supplier/Suppliers"));
const SupplierDetails = lazy(() => import("@backend/pages/accounts/supplier/SupplierDetails"));
const SupplierPayments = lazy(() => import("@/backend/pages/accounts/supplier/SupplierPayments"));
const ChartOfAccounts = lazy(() => import("@backend/pages/accounts/ChartOfAccounts"));
const JournalEntries = lazy(() => import("@backend/pages/accounts/JournalEntries"));
const GeneralLedger = lazy(() => import("@backend/pages/accounts/GeneralLedger"));
const ProfitLossReport = lazy(() => import("@backend/pages/accounts/ProfitLossReport"));
const FinanceSettings = lazy(() => import("@backend/pages/accounts/FinanceSettings"));
const AllBlogs = lazy(() => import("@backend/pages/blogs/AllBlogs"));
const AddNewBlog = lazy(() => import("@backend/pages/blogs/AddNewBlog"));
const BlogCategories = lazy(() => import("@backend/pages/blogs/BlogCategories"));
const BlogComments = lazy(() => import("@backend/pages/blogs/BlogComments"));
const BlogAuthors = lazy(() => import("@backend/pages/blogs/BlogAuthors"));
const BlogSettings = lazy(() => import("@backend/pages/blogs/BlogSettings"));
const ActivityLogs = lazy(() => import("@backend/pages/ActivityLogs"));
const DashboardAnalytics = lazy(
    () => import("@backend/pages/reports-analytics/DashboardAnalytics")
);
const SalesReport = lazy(() => import("@backend/pages/reports-analytics/SalesReport"));
const CustomerReport = lazy(() => import("@backend/pages/reports-analytics/CustomerReport"));
const RevenueReport = lazy(() => import("@backend/pages/reports-analytics/RevenueReport"));
const StaffPerformance = lazy(() => import("@backend/pages/reports-analytics/StaffPerformance"));

const guestRoutes = [
    { path: "login", title: null, element: <Login /> },
];

const adminRoutes = [
    { index: true, title: null, element: <DashboardEntry /> },
    { path: "profile/:id?", title: "Profile", element: <ProfileRoute /> },
    { path: "settings", title: null, element: <SettingPage />, permission: ["settings", "queue-manager"] },
    { path: "theme-settings", title: null, element: <ThemeSettingsPage />, permission: "settings" },
    { path: "languages", title: "Languages", element: <Languages />, permission: "languages" },
    {
        path: "languages/translations/:locale?",
        title: "Translations",
        element: <Translations />,
        permission: "translation",
    },
    { path: "custom-form", title: "Custom Form", element: <CustomForm /> },
    { path: "customers", title: null, element: <CustomerList />, permission: "customers" },
    {
        path: "customer-audiences",
        title: "Customer Audiences",
        element: <CustomerAudiences />,
        permission: ["customer-audiences", "ecommerce-audiences"],
    },
    {
        path: "customers/:id/profile",
        title: "Customer Profile",
        element: <CustomerProfile />,
        permission: "customers",
    },
    { path: "users", title: "User List", element: <UserList />, permission: "user-list" },
    {
        path: "testimonials",
        title: "Testimonial List",
        element: <TestimonialList />,
        permission: "testimonials",
    },
    { path: "reviews", title: "Reviews", element: <ReviewList />, permission: "reviews" },
    { path: "faq", title: "FAQ", element: <FaqList />, permission: "faq" },
    {
        path: "activity-logs",
        title: "Activity Logs",
        element: <ActivityLogs />,
        permission: "activity-logs",
    },
    { path: "roles", title: "Role List", element: <RoleList />, permission: "role-list" },
    { path: "teams", title: "Team List", element: <TeamList />, permission: "team-list" },
    {
        path: "short-links",
        title: "Short Links",
        element: <ShortLinks />,
        permission: "short-links",
    },
    {
        path: "media/library",
        title: "Media Library",
        element: <MediaManager />,
        permission: "media-list",
    },
    {
        path: "inbox",
        title: null,
        element: <InboxPage />,
        permission: ["contacts", "conversations-inbox-list", "support-tickets-list"],
    },
    {
        path: "contacts",
        title: null,
        element: <Navigate to="/admin/inbox?source=enquiries" replace />,
        permission: "contacts",
    },
    {
        path: "notifications",
        title: "Notification Center",
        element: <NotificationCenter />,
        permission: "notifications",
    },
    { path: "attributes", title: "Attribute Manager", element: <AttributeManager /> },
    {
        path: "attributes/:attributeId/options",
        title: "Attribute Option Manager",
        element: <AttributeOptionManager />,
    },
    { path: "features", title: "Feature Manager", element: <FeatureManager /> },
    {
        path: "features/:featureId/options",
        title: "Feature Option Manager",
        element: <FeatureOptionManager />,
    },
    { path: "locations", title: "Location Manager", element: <LocationManager /> },
    { path: "categories", title: "Category Manager", element: <CategoryManager /> },
    { path: "pages", title: "Pages", element: <PageList />, permission: "page-list" },
    { path: "themes", title: "Themes", element: <ThemeManager />, permission: "themes" },
    {
        path: "details-templates",
        title: "Details Templates",
        element: <DetailsTemplateList />,
        permission: "details-templates",
    },
    {
        path: "page/create",
        title: "Create Page",
        element: <PageCreate />,
        permission: "page-create",
    },
    { path: "page/edit/:id", title: "Edit Page", element: <PageEdit />, permission: "page-edit" },
    { path: "menu/:menu_id?", title: "Menu Builder", element: <MenuBuilder />, permission: "menu" },

    { path: "quotations", title: "Quotations", element: <Quotations />, permission: "quotations" },
    {
        path: "quotations/create",
        title: "Create Quotation",
        element: <QuotationForm />,
        permission: "quotations-create",
    },
    {
        path: "quotations/:id/edit",
        title: "Edit Quotation",
        element: <QuotationForm />,
        permission: "quotations-edit",
    },
    {
        path: "quotations/:id",
        title: "Quotation Details",
        element: <QuotationDetails />,
        permission: "quotations",
    },
    {
        path: "create-quotation",
        title: "Create Quotation",
        element: <QuotationForm />,
        permission: "quotations-create",
    },
    { path: "proposals", title: "Proposals", element: <Proposals />, permission: "proposals" },
    {
        path: "proposals/create",
        title: "Create Proposal",
        element: <ProposalForm />,
        permission: "proposals-create",
    },
    {
        path: "proposals/:id/edit",
        title: "Edit Proposal",
        element: <ProposalForm />,
        permission: "proposals-edit",
    },
    {
        path: "proposals/:id",
        title: "Proposal Details",
        element: <ProposalDetails />,
        permission: "proposals",
    },
    { path: "invoices", title: "Invoices", element: <InvoiceDashboard />, permission: "invoices" },
    {
        path: "invoices/create",
        title: "Create Invoice",
        element: <InvoiceForm />,
        permission: "invoices-create",
    },
    {
        path: "invoices/:id/edit",
        title: "Edit Invoice",
        element: <InvoiceForm />,
        permission: "invoices-edit",
    },
    {
        path: "invoices/:id",
        title: "Invoice Details",
        element: <InvoiceDetails />,
        permission: "invoices",
    },
    {
        path: "accounts-dashboard",
        title: "Accounts Dashboard",
        element: <AccountsDashboard />,
        permission: "accounts-dashboard",
    },
    {
        path: "transactions",
        title: "Transactions",
        element: <PaymentTransactions />,
        permission: "transactions",
    },
    { path: "refunds", title: "Refunds", element: <Refunds />, permission: "refunds" },
    { path: "expenses", title: "Expenses", element: <Expenses />, permission: "expenses" },
    {
        path: "expenses/create",
        title: "Create Expense",
        element: <ExpenseFormPage />,
        permission: "expenses",
    },
    {
        path: "expenses/:id/edit",
        title: "Edit Expense",
        element: <ExpenseFormPage />,
        permission: "expenses",
    },
    {
        path: "expenses/:id",
        title: "Expense Details",
        element: <ExpenseDetails />,
        permission: "expenses",
    },
    {
        path: "expense-categories",
        title: "Expense Categories",
        element: <ExpenseCategories />,
        permission: "expense-categories",
    },
    { path: "suppliers", title: "Suppliers", element: <Suppliers />, permission: "suppliers" },
    {
        path: "suppliers/:id",
        title: "Supplier Details",
        element: <SupplierDetails />,
        permission: "suppliers",
    },
    {
        path: "supplier-payments",
        title: "Supplier Payments",
        element: <SupplierPayments />,
        permission: "supplier-payments",
    },
    {
        path: "chart-of-accounts",
        title: "Chart of Accounts",
        element: <ChartOfAccounts />,
        permission: "chart-of-accounts",
    },
    {
        path: "journal-entries",
        title: "Journal Entries",
        element: <JournalEntries />,
        permission: "journal-entries",
    },
    {
        path: "general-ledger",
        title: "General Ledger",
        element: <GeneralLedger />,
        permission: "general-ledger",
    },
    {
        path: "profit-loss-report",
        title: "Profit & Loss Report",
        element: <ProfitLossReport />,
        permission: "profit-loss-report",
    },
    {
        path: "finance-settings",
        title: "Finance Settings",
        element: <FinanceSettings />,
        permission: "finance-settings",
    },

    { path: "all-blogs", title: "All Blogs", element: <AllBlogs />, permission: "all-blogs" },
    {
        path: "add-new-blog",
        title: "Add New Blog",
        element: <AddNewBlog />,
        permission: "add-new-blog",
    },
    {
        path: "blogs/:id/edit",
        title: "Edit Blog",
        element: <AddNewBlog />,
        permission: ["blog-posts-edit", "add-new-blog"],
    },
    {
        path: "blog-categories",
        title: "Blog Categories",
        element: <BlogCategories />,
        permission: "blog-categories",
    },
    {
        path: "blog-comments",
        title: "Blog Comments",
        element: <BlogComments />,
        permission: "blog-comments",
    },
    {
        path: "blog-authors",
        title: "Blog Authors",
        element: <BlogAuthors />,
        permission: "blog-authors",
    },
    {
        path: "blog-settings",
        title: "Blog Settings",
        element: <BlogSettings />,
        permission: "blog-settings",
    },
    {
        path: "dashboard-analytics",
        title: "Dashboard Analytics",
        element: <DashboardAnalytics />,
        permission: "dashboard-analytics",
    },
    {
        path: "sales-report",
        title: "Sales Report",
        element: <SalesReport />,
        permission: "sales-report",
    },
    {
        path: "customer-report",
        title: "Customer Report",
        element: <CustomerReport />,
        permission: "customer-report",
    },
    {
        path: "revenue-report",
        title: "Revenue Report",
        element: <RevenueReport />,
        permission: "revenue-report",
    },
    {
        path: "staff-performance",
        title: "Staff Performance",
        element: <StaffPerformance />,
        permission: "staff-performance-report",
    },
    {
        path: "agent-performance-report",
        title: "Staff Performance",
        element: <StaffPerformance />,
        permission: "staff-performance-report",
    },
];

function renderRoute(route) {
    const element = (
        <PermissionRoute permission={route.permission}>
            <>
                {route.title && <PageTitle>{route.title}</PageTitle>}
                {route.element}
            </>
        </PermissionRoute>
    );

    if (route.index) {
        return <Route key="index" index element={element} />;
    }

    return <Route key={route.path} path={route.path} element={element} />;
}

const guestRouteElements = guestRoutes.map(renderRoute);
const adminRouteElements = adminRoutes.map(renderRoute);

export default function AppRoutes() {
    return (
        <Routes>
            <Route path="admin">
                <Route element={<GuestRoute />}>{guestRouteElements}</Route>
                <Route path="forgot-password" element={<Login initialMode="forgot" />} />
                <Route path="reset-password/:token" element={<PasswordRecovery />} />
                <Route element={<AuthRoute allowedRoles={"admin"} />}>
                    <Route element={<AdminLayout />}>
                        {adminRouteElements}
                        {packageRouteElements}
                        <Route path="*" element={<NotFound />} />
                    </Route>

                    <Route
                        path="page/builder/:id"
                        element={
                            <PermissionRoute permission="page-edit">
                                <>
                                    <PageTitle>Page Builder</PageTitle>
                                    <PageBuilder />
                                </>
                            </PermissionRoute>
                        }
                    />
                    <Route
                        path="template-builder/:context/:source?"
                        element={<DetailsTemplateBuilderAccess />}
                    />
                    {packageFullscreenRouteElements}
                </Route>
            </Route>
        </Routes>
    );
}
