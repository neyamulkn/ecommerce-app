import { useCallback, useEffect, useState } from "react";

// Same key and colors as the inline script in frontend.blade.php, which sets the mode before first paint.
const STORAGE_KEY = "store-color-mode";
const CHANGE_EVENT = "store:color-mode";
const THEME_COLORS = { light: "#ffffff", dark: "#0e1525" };

const isDark = () => document.documentElement.classList.contains("dark");

const savedMode = () => {
    try {
        return window.localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
};

function applyColorMode(dark) {
    document.documentElement.classList.toggle("dark", dark);
    document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", dark ? THEME_COLORS.dark : THEME_COLORS.light);
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Storefront light/dark mode. Follows the device setting until the visitor picks a mode,
 * then remembers the pick. Every toggle on the page stays in sync.
 */
export default function useColorMode() {
    const [dark, setDark] = useState(isDark);

    useEffect(() => {
        const sync = () => setDark(isDark());
        const query = window.matchMedia?.("(prefers-color-scheme: dark)");
        const followDevice = (event) => {
            if (!savedMode()) applyColorMode(event.matches);
        };

        window.addEventListener(CHANGE_EVENT, sync);
        query?.addEventListener?.("change", followDevice);

        return () => {
            window.removeEventListener(CHANGE_EVENT, sync);
            query?.removeEventListener?.("change", followDevice);
        };
    }, []);

    const toggle = useCallback(() => {
        const next = !isDark();
        try {
            window.localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
        } catch {
            // Private mode: the choice lasts for this page view only.
        }
        applyColorMode(next);
    }, []);

    return { dark, toggle };
}
