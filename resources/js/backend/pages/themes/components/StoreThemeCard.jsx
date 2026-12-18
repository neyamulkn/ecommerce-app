import { Download } from "lucide-react";

import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import { Spinner } from "@backend/components/ui/spinner";

import ThemeCover from "./ThemeCover";

export const priceLabel = (item) => (item.price_type === "paid" ? `${item.currency} ${item.price}` : "Free");

export function StoreAction({ item, mode, installing, disabled, onInstall }) {
    if (item.coming_soon) {
        return <span className="text-xs text-cGray400">Coming soon</span>;
    }

    if (item.can_install) {
        return (
            <Button size="sm" onClick={() => onInstall(item)} disabled={disabled}>
                {installing ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                {installing
                    ? mode === "update" ? "Updating..." : "Installing..."
                    : mode === "update" ? "Update" : item.can_claim && !item.purchased ? "Get free & activate" : "Install & activate"}
            </Button>
        );
    }

    return item.purchase_url ? (
        <Button size="sm" variant="outline" asChild>
            <a href={item.purchase_url} target="_blank" rel="noreferrer">
                {item.purchase_label || "Contact us"}
            </a>
        </Button>
    ) : (
        <span className="text-xs text-cGray400">{item.purchase_message || "Not available"}</span>
    );
}

export default function StoreThemeCard({ item, mode, installing, disabled, onInstall, onDetails }) {
    return (
        <div className="flex flex-col overflow-hidden rounded-xl border common-border-color bg-white">
            <ThemeCover
                name={item.name}
                image={item.screenshots?.[0]?.thumb || item.logo_url}
                pages={item.screenshots?.length || 0}
                onOpen={() => onDetails?.(item)}
            >
                <Badge
                    className={`absolute left-3 top-3 ${
                        item.price_type === "paid"
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                >
                    {priceLabel(item)}
                </Badge>
            </ThemeCover>

            <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="space-y-1">
                    <p className="text-sm font-semibold text-cPageTitle">{item.name}</p>
                    {item.summary || item.description ? (
                        <p className="line-clamp-2 text-xs text-cGray500">{item.summary || item.description}</p>
                    ) : null}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2">
                    <span className="text-xs text-cGray400">v{item.current_version}</span>
                    <StoreAction item={item} mode={mode} installing={installing} disabled={disabled} onInstall={onInstall} />
                </div>
            </div>
        </div>
    );
}
