import { Check, ChevronDown, Globe } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import NotificationDropdown from "@backend/components/notification/NotificationDropdown";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { SidebarTrigger } from "@backend/components/ui/sidebar";
import GlobalUpdateIndicator from "@backend/components/updates/GlobalUpdateIndicator";
import { useBackendTranslation } from "@backend/contexts/BackendTranslationContext";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import HeaderMenuSearch from "@backend/layouts/partials/HeaderMenuSearch";
import SectionTabs from "@backend/layouts/partials/SectionTabs";
import { getLanguageFlagUrl } from "@backend/utils/presetLangs";

import UserDropdown from "../../components/ui/custom/UserDropdown";

function LanguageFlag({ code }) {
    return <img src={getLanguageFlagUrl(code)} alt="" className="size-5 shrink-0 rounded-full border border-slate-200 object-cover" />;
}

export function SiteHeader() {
    const { locale, setLocale, loading: translationLoading } = useBackendTranslation();
    const adminLogo = useSiteSetting("branding_settings.admin_logo", "");
    const mainLogo = useSiteSetting("branding_settings.main_logo", "");
    const headerLogo = adminLogo || mainLogo || "/assets/images/logo/main-logo.svg";
    const [languages, setLanguages] = useState([]);
    const [languagesLoading, setLanguagesLoading] = useState(false);

    useEffect(() => {
        let active = true;

        const loadLanguages = async () => {
            try {
                setLanguagesLoading(true);
                const response = await api.get("/languages");
                const nextLanguages = (response.data || [])
                    .filter((language) => Number(language.status) === 1)
                    .sort(
                        (a, b) =>
                            Number(b.is_default) - Number(a.is_default) ||
                            String(a.label || "").localeCompare(String(b.label || ""))
                    );

                if (!active) return;

                setLanguages(nextLanguages);

                if (
                    nextLanguages.length > 0 &&
                    !nextLanguages.some((language) => language.code === locale)
                ) {
                    const defaultLanguage =
                        nextLanguages.find((language) => Number(language.is_default) === 1) ||
                        nextLanguages[0];
                    if (defaultLanguage?.code) {
                        setLocale(defaultLanguage.code);
                    }
                }
            } catch (error) {
                console.error("Failed to load backend header languages:", error);
            } finally {
                if (active) {
                    setLanguagesLoading(false);
                }
            }
        };

        loadLanguages();

        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (languages.length === 0) {
            return;
        }

        if (!languages.some((language) => language.code === locale)) {
            const defaultLanguage =
                languages.find((language) => Number(language.is_default) === 1) || languages[0];
            if (defaultLanguage?.code) {
                setLocale(defaultLanguage.code);
            }
        }
    }, [languages, locale, setLocale]);

    const languageOptions = useMemo(
        () =>
            languages.map((language) => ({
                code: language.code,
                label: language.label || String(language.code || "").toUpperCase(),
            })),
        [languages]
    );
    const switcherLoading = translationLoading || languagesLoading;

    return (
        <header className="w-full shrink-0 rounded-2xl border bg-card shadow-[0_1px_2px_rgb(16_16_16/0.04)]">
            <div className="flex h-16 w-full min-w-0 items-center gap-2 px-3 sm:gap-2.5 sm:pr-3 sm:pl-4">
                <SidebarTrigger
                    title="Collapse or open menu"
                    className="size-10 shrink-0 rounded-full border bg-card text-foreground hover:bg-background hover:text-foreground"
                />
                {/* The sidebar carries the logo; phones show it here because the menu is closed by default. */}
                <img
                    src={headerLogo}
                    alt="Admin logo"
                    className="max-h-8 max-w-[96px] shrink-0 object-contain md:hidden"
                />
                <HeaderMenuSearch />
                <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2.5">
                    <a
                        href="/"
                        target="_blank"
                        rel="noreferrer"
                        title="Visit website"
                        aria-label="Visit website"
                        className="hidden size-10 shrink-0 items-center justify-center rounded-full border bg-card text-gray-600 transition hover:bg-background hover:text-gray-900 sm:flex"
                    >
                        <Globe className="size-[18px]" />
                    </a>
                    {languageOptions.length > 0 ? (
                        <DropdownMenu>
                            <DropdownMenuTrigger
                                disabled={switcherLoading}
                                title="Change language"
                                aria-label={`Language: ${String(locale || "").toUpperCase()}`}
                                className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium text-slate-700 outline-none transition hover:bg-background focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
                            >
                                <LanguageFlag code={locale} />
                                {String(locale || "").toUpperCase()}
                                <ChevronDown className="size-3.5 text-slate-400" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                                {languageOptions.map((language) => (
                                    <DropdownMenuItem key={language.code} onClick={() => setLocale(language.code)}>
                                        <LanguageFlag code={language.code} />
                                        <span className="min-w-0 flex-1 truncate">{language.label}</span>
                                        <span className="text-xs text-muted-foreground">{String(language.code || "").toUpperCase()}</span>
                                        {language.code === locale ? <Check className="size-4 text-primary" /> : null}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    ) : null}
                    <GlobalUpdateIndicator />
                    <NotificationDropdown />

                    <UserDropdown />
                </div>
            </div>
            <SectionTabs />
        </header>
    );
}
