import { resolveThemePage } from '@frontend/theme/themePageRegistry';

/** Renders the active theme's `pages/<name>.jsx` when it ships one, otherwise the core page (`fallback`). */
export default function ThemeablePage({ name, fallback: Fallback, ...props }) {
    const ThemePage = resolveThemePage(name);

    return ThemePage ? <ThemePage {...props} /> : <Fallback {...props} />;
}
