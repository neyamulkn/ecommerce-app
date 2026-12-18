import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import api from "@backend/api/axios";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@backend/components/ui/tabs";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import ThemeGallery from "./components/ThemeGallery";
import ThemeStore from "./components/ThemeStore";

export default function ThemeManager() {
    const can = useCan();
    const canManage = can("themes-manage");
    const [tab, setTab] = useState("installed");
    const [activeTheme, setActiveTheme] = useState("default");
    const [themes, setThemes] = useState([]);
    const [loading, setLoading] = useState(true);
    // Slug of a theme just installed from the store, whose activate dialog opens on the Installed tab.
    const [activateRequest, setActivateRequest] = useState("");
    const [searchParams, setSearchParams] = useSearchParams();

    // "Activate this theme" on the site's preview bar lands here with ?activate=<theme>.
    useEffect(() => {
        const requested = searchParams.get("activate");
        if (!requested) return;
        setActivateRequest(requested);
        setSearchParams((params) => {
            params.delete("activate");
            return params;
        }, { replace: true });
    }, [searchParams, setSearchParams]);

    // Installed themes come from this server only, so the page works without the central portal.
    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get("/theme-manager");
            setActiveTheme(response.data?.data?.active_theme || "default");
            setThemes(response.data?.data?.themes || []);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load themes.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const handleInstalled = async (item) => {
        await load();
        if (!item) return;
        setActivateRequest(item.slug);
        setTab("installed");
    };

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold text-cPageTitle">Themes</h1>
                <p className="text-sm text-cGray500">
                    Change how your website looks. Your pages and content stay the same when you switch.
                </p>
            </div>

            <Tabs value={tab} onValueChange={setTab}>
                <TabsList>
                    <TabsTrigger value="installed">Installed</TabsTrigger>
                    {canManage ? <TabsTrigger value="store">Store</TabsTrigger> : null}
                </TabsList>

                <TabsContent value="installed" className="pt-2">
                    <ThemeGallery
                        themes={themes}
                        activeTheme={activeTheme}
                        loading={loading}
                        canManage={canManage}
                        onActivated={load}
                        activateRequest={activateRequest}
                        onActivateRequestHandled={() => setActivateRequest("")}
                    />
                </TabsContent>

                {canManage ? (
                    <TabsContent value="store" className="pt-2">
                        {/* Mounted only while open: the portal is contacted when the admin looks at the store. */}
                        {tab === "store" ? <ThemeStore installedThemes={themes} onInstalled={handleInstalled} /> : null}
                    </TabsContent>
                ) : null}
            </Tabs>
        </div>
    );
}
