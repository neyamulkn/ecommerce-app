import { Check, Eye } from "lucide-react";

import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";

import ThemeCover from "./ThemeCover";
import { getThemeScreenshot } from "./themeScreenshots";

export function ThemeActions({ theme, isActive, disabled, canManage, onActivate, onDeactivate, onPreview, onUninstall }) {
    if (isActive) {
        // The default theme is what the site falls back to, so there is nothing to switch off.
        return canManage && theme.value !== "default" ? (
            <Button size="sm" variant="outline" onClick={() => onDeactivate(theme)} disabled={disabled}>
                Deactivate
            </Button>
        ) : null;
    }

    if (theme.usable === false) {
        return <span className="text-xs text-red-600">License inactive</span>;
    }

    return (
        <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => onPreview(theme)} disabled={disabled}>
                <Eye className="h-4 w-4" />
                Preview
            </Button>
            {canManage ? (
                <Button size="sm" onClick={() => onActivate(theme)} disabled={disabled}>
                    Activate
                </Button>
            ) : null}
            {canManage && theme.removable ? (
                <Button size="sm" variant="ghost" onClick={() => onUninstall(theme)} disabled={disabled}>
                    Uninstall
                </Button>
            ) : null}
        </div>
    );
}

/** First page screenshot as the cover; themes without a screenshots folder may still ship screenshot.png. */
export const themeCover = (theme) => theme.screenshots?.[0]?.thumb || getThemeScreenshot(theme.value);

export default function ThemeCard({ theme, isActive, onDetails, ...actions }) {

    return (
        <div
            className={`flex flex-col overflow-hidden rounded-xl border bg-white ${
                isActive ? "border-emerald-500 ring-1 ring-emerald-500" : "common-border-color"
            }`}
        >
            <ThemeCover name={theme.label} image={themeCover(theme)} pages={theme.screenshots?.length || 0} onOpen={() => onDetails?.(theme)}>
                {isActive ? (
                    <Badge className="absolute left-3 top-3 border-emerald-200 bg-emerald-50 text-emerald-700">
                        <Check className="h-3.5 w-3.5" />
                        Active
                    </Badge>
                ) : null}
            </ThemeCover>

            <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="space-y-1">
                    <p className="text-sm font-semibold text-cPageTitle">{theme.label}</p>
                    {theme.description ? (
                        <p className="line-clamp-2 text-xs text-cGray500">{theme.description}</p>
                    ) : null}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2">
                    <span className="text-xs text-cGray400">
                        {[theme.version && `v${theme.version}`, theme.author].filter(Boolean).join(" · ")}
                    </span>
                    <ThemeActions theme={theme} isActive={isActive} {...actions} />
                </div>
            </div>
        </div>
    );
}
