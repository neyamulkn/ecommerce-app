import { useCallback, useEffect, useState } from "react";

import PageTitle from "@backend/components/PageTitle";
import { useAuth } from "@backend/contexts/AuthContext";
import { adminDashboardService } from "@backend/services/adminDashboardService";

import DashboardOverview from "./DashboardOverview";

function greeting(hour) {
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";

    return "Good evening";
}

function DashboardSkeleton() {
    return (
        <div className="animate-pulse space-y-5">
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((item) => (
                    <div key={item} className="h-44 rounded-2xl bg-muted" />
                ))}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
                <div className="h-96 rounded-2xl bg-muted" />
                <div className="h-96 rounded-2xl bg-muted" />
            </div>
        </div>
    );
}

export default function Dashboard() {
    const { user } = useAuth();
    const [dashboard, setDashboard] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const now = new Date();
    const firstName = String(user?.name || "").trim().split(/\s+/)[0];
    const today = new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(now);

    const loadDashboard = useCallback(async () => {
        setIsLoading(true);
        setError("");

        try {
            setDashboard(await adminDashboardService.show());
        } catch (requestError) {
            setError(
                requestError?.response?.data?.message ||
                    "The dashboard could not be loaded. Please try again."
            );
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    return (
        <div className="@container/main flex flex-1 flex-col gap-5 pb-6">
            <PageTitle>Dashboard</PageTitle>
            <div>
                <h1 className="text-[22px] leading-tight font-semibold tracking-tight sm:text-[28px]">
                    {greeting(now.getHours())}
                    {firstName ? `, ${firstName}` : ""}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    {today} · Everything happening across your business today.
                </p>
            </div>
            {isLoading ? (
                <DashboardSkeleton />
            ) : error ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-900 dark:bg-rose-950/30">
                    <p className="font-medium text-rose-700 dark:text-rose-300">{error}</p>
                    <button
                        type="button"
                        title="Retry loading dashboard"
                        onClick={() => loadDashboard()}
                        className="mt-4 rounded-full bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
                    >
                        Try again
                    </button>
                </div>
            ) : (
                <DashboardOverview dashboard={dashboard} />
            )}
        </div>
    );
}
