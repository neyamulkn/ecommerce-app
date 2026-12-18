// A theme shows its preview by shipping `screenshot.(png|jpg|jpeg|webp)` in its folder:
// resources/js/themes/<ThemeKey>/screenshot.png
const screenshots = import.meta.glob("/resources/js/themes/*/screenshot.{png,jpg,jpeg,webp}", {
    eager: true,
    query: "?url",
    import: "default",
});

const screenshotsByTheme = Object.fromEntries(
    Object.entries(screenshots).map(([path, url]) => [path.split("/")[4].toLowerCase(), url])
);

export const getThemeScreenshot = (themeKey) => screenshotsByTheme[String(themeKey).toLowerCase()] || null;
