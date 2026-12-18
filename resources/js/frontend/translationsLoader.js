// translationsLoader.js
// Dynamically import translation files for lazy loading

import apiFetch from "@frontend/api/apiFetch";

export async function loadTranslations(locale) {
    const response = await apiFetch.get(`/translations/${locale}?group=frontend`);
    return response?.translations || {};
}

export async function loadAvailableLocales() {
    try {
        const response = await apiFetch.get("/languages");
        const languages = Array.isArray(response) ? response : [];

        return languages
            .map((language) => ({
                code: String(language.code || "").trim().toLowerCase(),
                label: String(language.label || "").trim() || String(language.code || "").toUpperCase(),
                is_default: Boolean(Number(language.is_default)),
                rtl: Boolean(Number(language.rtl)),
            }))
            .filter((language) => language.code !== "")
            .sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.label.localeCompare(b.label));
    } catch (error) {
        console.error("Failed to load frontend languages:", error);
        return [];
    }
}
