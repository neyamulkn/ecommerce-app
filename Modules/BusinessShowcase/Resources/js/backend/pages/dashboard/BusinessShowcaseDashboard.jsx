import {
    AlertCircle,
    ArrowRight,
    BadgeCheck,
    BriefcaseBusiness,
    Building2,
    FolderKanban,
    Handshake,
    Package,
    Plus,
    RefreshCw,
    Sparkles,
    Tags,
    TrendingUp,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { businessShowcaseDashboardService } from "../../services/businessShowcaseService";

const EMPTY_SUMMARY = {
    products: 0,
    published_products: 0,
    featured_products: 0,
    categories: 0,
    brands: 0,
    services: 0,
    projects: 0,
    clients: 0,
};

const numberFormatter = new Intl.NumberFormat();

function StatCard({ accent, description, icon: Icon, label, to, value }) {
    return (
        <Link
            to={to}
            className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg dark:border-cDarkCharcoal dark:bg-cDarkView dark:hover:border-slate-600"
        >
            <div className={`absolute inset-x-0 top-0 h-1 ${accent.bar}`} />
            <div className="flex items-start justify-between gap-4">
                <div className={`flex size-11 items-center justify-center rounded-xl ${accent.icon}`}>
                    <Icon size={21} />
                </div>
                <ArrowRight
                    size={17}
                    className="text-slate-300 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-slate-600 dark:group-hover:text-slate-200"
                />
            </div>
            <p className="mt-5 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {numberFormatter.format(Number(value) || 0)}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p>
        </Link>
    );
}

function DashboardSkeleton() {
    return (
        <div className="animate-pulse space-y-5" aria-label="Loading dashboard">
            <div className="h-44 rounded-3xl bg-slate-200 dark:bg-slate-800" />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                    <div key={index} className="h-48 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                ))}
            </div>
            <div className="grid gap-5 xl:grid-cols-3">
                <div className="h-72 rounded-2xl bg-slate-200 xl:col-span-2 dark:bg-slate-800" />
                <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            </div>
        </div>
    );
}

export default function BusinessShowcaseDashboard() {
    const [summary, setSummary] = useState(EMPTY_SUMMARY);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadOverview = useCallback(async ({ background = false, signal } = {}) => {
        background ? setRefreshing(true) : setLoading(true);
        setError("");

        try {
            const response = await businessShowcaseDashboardService.overview({ signal });
            setSummary({ ...EMPTY_SUMMARY, ...(response.data?.data || {}) });
        } catch (requestError) {
            if (requestError?.code !== "ERR_CANCELED") {
                setError(
                    requestError?.response?.data?.message ||
                        "Dashboard data could not be loaded. Please try again."
                );
            }
        } finally {
            if (!signal?.aborted) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        loadOverview({ signal: controller.signal });
        return () => controller.abort();
    }, [loadOverview]);

    const dashboardData = useMemo(() => {
        const products = Number(summary.products) || 0;
        const publishedProducts = Number(summary.published_products) || 0;
        const featuredProducts = Number(summary.featured_products) || 0;
        const portfolioItems =
            (Number(summary.services) || 0) +
            (Number(summary.projects) || 0) +
            (Number(summary.clients) || 0);

        return {
            featuredRate: products > 0 ? Math.round((featuredProducts / products) * 100) : 0,
            portfolioItems,
            publishRate: products > 0 ? Math.round((publishedProducts / products) * 100) : 0,
            totalRecords: products + (Number(summary.categories) || 0) + portfolioItems,
        };
    }, [summary]);

    const cards = [
        {
            label: "Products",
            value: summary.products,
            icon: Package,
            to: "/admin/business-showcase/products",
            description: `${numberFormatter.format(Number(summary.published_products) || 0)} published in your catalog`,
            accent: {
                bar: "bg-blue-500",
                icon: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
            },
        },
        {
            label: "Categories",
            value: summary.categories,
            icon: Tags,
            to: "/admin/categories?module=business-showcase",
            description: "Product groups organizing your catalog",
            accent: {
                bar: "bg-violet-500",
                icon: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
            },
        },
        {
            label: "Services",
            value: summary.services,
            icon: BriefcaseBusiness,
            to: "/admin/business-showcase/services",
            description: "Business capabilities ready to showcase",
            accent: {
                bar: "bg-cyan-500",
                icon: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300",
            },
        },
        {
            label: "Projects",
            value: summary.projects,
            icon: FolderKanban,
            to: "/admin/business-showcase/projects",
            description: "Portfolio and completed work entries",
            accent: {
                bar: "bg-indigo-500",
                icon: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
            },
        },
    ];

    const collectionRows = [
        {
            label: "Clients & partners",
            value: summary.clients,
            icon: Handshake,
            to: "/admin/business-showcase/clients",
            color: "bg-rose-50 text-rose-500 dark:bg-rose-500/15",
        },
        {
            label: "Featured products",
            value: summary.featured_products,
            icon: Sparkles,
            to: "/admin/business-showcase/products",
            color: "bg-amber-50 text-amber-500 dark:bg-amber-500/15",
        },
        {
            label: "Published products",
            value: summary.published_products,
            icon: BadgeCheck,
            to: "/admin/business-showcase/products",
            color: "bg-emerald-50 text-emerald-500 dark:bg-emerald-500/15",
        },
    ];

    const overviewMetrics = [
        {
            label: "Total records",
            value: numberFormatter.format(dashboardData.totalRecords),
            icon: Package,
            color: "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
        },
        {
            label: "Catalog published",
            value: `${dashboardData.publishRate}%`,
            icon: BadgeCheck,
            color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
        },
        {
            label: "Products featured",
            value: `${dashboardData.featuredRate}%`,
            icon: Sparkles,
            color: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
        },
        {
            label: "Portfolio records",
            value: numberFormatter.format(dashboardData.portfolioItems),
            icon: FolderKanban,
            color: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
        },
    ];

    if (loading) return <DashboardSkeleton />;

    if (error) {
        return (
            <div className="flex min-h-96 items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 dark:border-cDarkCharcoal dark:bg-cDarkView">
                <div className="max-w-md text-center">
                    <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-red-50 text-red-500 dark:bg-red-500/15">
                        <AlertCircle size={23} />
                    </div>
                    <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                        Unable to load the dashboard
                    </h2>
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{error}</p>
                    <button
                        type="button"
                        onClick={() => loadOverview()}
                        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-cPrimary500 px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
                    >
                        <RefreshCw size={16} /> Try again
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-4">
            <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-cDarkCharcoal dark:bg-cDarkView">
                <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-cPrimary500 via-blue-500 to-violet-500" />
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-4">
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cPrimary500/10 text-cPrimary600 dark:bg-cPrimary500/15 dark:text-cPrimary300">
                            <Building2 size={22} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-bold uppercase tracking-wider text-cPrimary600 dark:text-cPrimary300">
                                Business Showcase
                            </p>
                            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                                Catalog overview
                            </h1>
                            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                                Track your catalog performance and manage showcase content from one
                                place.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => loadOverview({ background: true })}
                            disabled={refreshing}
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                            Refresh
                        </button>
                        <Link
                            to="/admin/business-showcase/products/create"
                            className="inline-flex items-center gap-2 rounded-xl bg-cPrimary500 px-4 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:opacity-95"
                        >
                            <Plus size={17} /> Add product
                        </Link>
                    </div>
                </div>
                <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {overviewMetrics.map(({ color, icon: Icon, label, value }) => (
                        <div
                            key={label}
                            className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/35 dark:hover:bg-slate-900/60"
                        >
                            <div
                                className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${color}`}
                            >
                                <Icon size={17} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-lg font-bold leading-5 text-slate-900 dark:text-white">
                                    {value}
                                </p>
                                <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                                    {label}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map((card) => (
                    <StatCard key={card.label} {...card} />
                ))}
            </section>

            <section className="grid gap-5 xl:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2 dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                Catalog readiness
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                Publishing and merchandising progress
                            </p>
                        </div>
                        <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                            <TrendingUp size={20} />
                        </div>
                    </div>

                    <div className="mt-6 space-y-6">
                        {[
                            {
                                label: "Published products",
                                rate: dashboardData.publishRate,
                                bar: "bg-emerald-500",
                                text: `${numberFormatter.format(Number(summary.published_products) || 0)} of ${numberFormatter.format(Number(summary.products) || 0)} products are live.`,
                            },
                            {
                                label: "Featured products",
                                rate: dashboardData.featuredRate,
                                bar: "bg-amber-400",
                                text: "Feature your strongest products to give them more visibility.",
                            },
                        ].map((item) => (
                            <div key={item.label}>
                                <div className="mb-2 flex items-center justify-between text-sm">
                                    <span className="font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                                    <span className="font-semibold text-slate-900 dark:text-white">{item.rate}%</span>
                                </div>
                                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div
                                        className={`h-full rounded-full transition-all duration-700 ${item.bar}`}
                                        style={{ width: `${item.rate}%` }}
                                    />
                                </div>
                                <p className="mt-2 text-xs text-slate-500">{item.text}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Collection overview
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Secondary showcase content
                    </p>
                    <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                        {collectionRows.map(({ color, icon: Icon, label, to, value }) => (
                            <Link key={label} to={to} className="group flex items-center gap-3 py-3.5">
                                <div className={`flex size-9 items-center justify-center rounded-lg ${color}`}>
                                    <Icon size={17} />
                                </div>
                                <span className="min-w-0 flex-1 text-sm font-medium text-slate-700 dark:text-slate-200">
                                    {label}
                                </span>
                                <span className="text-sm font-bold text-slate-900 dark:text-white">
                                    {numberFormatter.format(Number(value) || 0)}
                                </span>
                                <ArrowRight size={15} className="text-slate-300 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                        ))}
                    </div>
                </div>
            </section>

            <section className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Recommended workflow
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Build a complete catalog in three simple steps
                    </p>
                    <div className="mt-5 grid gap-3 md:grid-cols-3">
                        {[
                            ["01", "Structure", "Create categories and brands for clear organization."],
                            ["02", "Publish", "Add products with media, details, and specifications."],
                            ["03", "Showcase", "Connect services, projects, and trusted clients."],
                        ].map(([step, title, text]) => (
                            <div key={step} className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/40">
                                <span className="text-xs font-bold text-cPrimary500">STEP {step}</span>
                                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
                                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{text}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Quick actions</p>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                        {[
                            ["Categories", Tags, "/admin/categories?module=business-showcase"],
                            ["Brands", BadgeCheck, "/admin/business-showcase/brands"],
                            ["Add service", BriefcaseBusiness, "/admin/business-showcase/services/create"],
                            ["Add project", FolderKanban, "/admin/business-showcase/projects/create"],
                        ].map(([label, Icon, to]) => (
                            <Link
                                key={label}
                                to={to}
                                className="group rounded-xl border border-slate-200 p-3 transition hover:border-cPrimary500 hover:bg-cPrimary500/5 dark:border-slate-700"
                            >
                                <Icon size={18} className="text-slate-500 transition group-hover:text-cPrimary500" />
                                <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</p>
                            </Link>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}
