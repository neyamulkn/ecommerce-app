import { Switch } from "@backend/components/ui/switch";
import { cn } from "@backend/lib/utils";

export default function ToggleItem({
    label,
    description,
    checked,
    onCheckedChange,
    disabled = false,
    badge,
    className,
}) {
    return (
        <div
            className={cn(
                "flex items-start justify-between gap-4 rounded-xl border border-border/80 bg-settings-surface-muted/70 px-4 py-3 transition-colors hover:bg-settings-surface-muted",
                className
            )}
        >
            <div className="space-y-1">
                <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-settings-ink">{label}</p>
                    {badge ? (
                        <span className="rounded-full bg-settings-brand-soft/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-settings-brand-deep">
                            {badge}
                        </span>
                    ) : null}
                </div>
                {description ? (
                    <p className="text-xs leading-relaxed text-settings-subtle">{description}</p>
                ) : null}
            </div>
            <Switch
                checked={checked}
                onCheckedChange={onCheckedChange}
                disabled={disabled}
                className="mt-0.5 data-[state=checked]:bg-settings-brand"
            />
        </div>
    );
}
