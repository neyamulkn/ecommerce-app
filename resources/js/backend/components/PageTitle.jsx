import { useSettingsContext } from "@backend/contexts/SettingsContext";

export default function PageTitle({ title, children, suffix = true }) {
    const { siteSettings } = useSettingsContext();
    const pageTitle = String(title ?? children ?? "").trim();
    const siteName = String(
        siteSettings?.site_settings?.site_name
        || globalThis.__ADMIN_SITE_NAME__
        || "Admin Panel"
    ).trim();

    if (!pageTitle) {
        return null;
    }

    return <title>{suffix ? `${pageTitle} | ${siteName}` : pageTitle}</title>;
}
