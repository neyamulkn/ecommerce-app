import { getRuntimeGlobalThemePackages } from "@/package-loader/packageRegistry";

/** Page keys are paths relative to `pages/`; folders distinguish pages with the same filename. */
const normalize = (value) =>
    String(value || "")
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "")
        .replace(/\.jsx$/i, "")
        .toLowerCase();

const corePagePaths = Object.keys(import.meta.glob("@frontend/pages/**/*.jsx"))
    .map((path) => path.split("/pages/")[1]?.replace(/\.jsx$/, ""))
    .filter(Boolean);

/** Builder pages retain their saved sections; only their presentation is replaced. */
export function resolveBuilderPageName(slug) {
    const aliases = { "about-us": "About", blog: "blog/BlogListPage" };
    const wanted = normalize(aliases[slug] || slug);

    return corePagePaths.find((path) => normalize(path) === wanted) || null;
}

/** The active theme's replacement for a themeable core page, or null. */
export function resolveThemePage(name) {
    const wanted = normalize(name);

    if (!wanted || wanted.split("/").some((part) => part === "." || part === "..")) return null;

    for (const definition of getRuntimeGlobalThemePackages()) {
        for (const [key, page] of Object.entries(definition.pages || {})) {
            if (normalize(key) === wanted) return page;
        }
    }

    return null;
}
