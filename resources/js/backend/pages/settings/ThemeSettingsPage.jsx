import { useMemo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import Forbidden from "@backend/pages/Forbidden";

import { settingsTabItems } from "./tabValues/settingsTabItems";

/**
 * Website & CMS → Theme Settings: the settings that shape the public website (Theme, Header & Footer,
 * SEO). The tabs under the top bar switch between them; each tab is the same form General Settings
 * used to show.
 */
export default function ThemeSettingsPage() {
    const can = useCan();
    const [searchParams] = useSearchParams();
    const tabs = useMemo(
        () => settingsTabItems.filter((item) => item.themeTab && can(item.permission || "settings")),
        [can]
    );
    const activeTab = tabs.find((item) => item.themeTab === searchParams.get("tab"));

    if (!tabs.length) {
        return <Forbidden />;
    }

    // A bare /theme-settings, or an unknown tab, opens the first one so the tab row shows which is open.
    if (!activeTab) {
        return <Navigate to={ROUTES.themeSettings(tabs[0].themeTab)} replace />;
    }

    const ActiveTabIcon = activeTab.icon;

    return (
        <div>
            <PageTitle>{activeTab.label} Settings</PageTitle>
            <div className="card">
                <header className="flex items-center justify-between border-b px-4 py-3">
                    <div>
                        <h1 className="flex items-center gap-2 text-lg font-medium text-cPageTitle sm:text-xl">
                            {ActiveTabIcon ? (
                                <span className="flex items-center justify-center rounded-lg bg-cPrimary50 p-1 text-cPrimary600">
                                    <ActiveTabIcon size={18} />
                                </span>
                            ) : null}
                            <span>{activeTab.label} Settings</span>
                        </h1>
                        <p className="text-sm text-body">{activeTab.desc}</p>
                    </div>
                </header>

                <div className="min-w-0 p-3 sm:p-6">
                    <div key={activeTab.name}>{activeTab.component}</div>
                </div>
            </div>
        </div>
    );
}
