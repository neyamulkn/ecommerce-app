import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@backend/components/ui/card";
import { cn } from "@backend/lib/utils";

export default function SettingsCard({
    title,
    description,
    icon,
    action,
    children,
    className,
    contentClassName,
}) {
    return (
        <Card
            className={cn(
                "relative overflow-hidden border-border/80 bg-settings-surface py-5 shadow-[0_18px_40px_-30px_rgba(17,24,39,0.45)]",
                className
            )}
        >
            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-settings-brand via-settings-teal to-settings-brand-soft" />
            {title || description || icon || action ? (
                <CardHeader className="gap-1 pb-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                            {icon ? (
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-settings-brand-soft/45 text-settings-brand-deep">
                                    {icon}
                                </span>
                            ) : null}
                            <div className="space-y-1">
                                {title ? (
                                    <CardTitle className="text-base text-settings-ink">
                                        {title}
                                    </CardTitle>
                                ) : null}
                                {description ? (
                                    <CardDescription className="text-sm text-settings-subtle">
                                        {description}
                                    </CardDescription>
                                ) : null}
                            </div>
                        </div>
                        {action ? <div className="shrink-0">{action}</div> : null}
                    </div>
                </CardHeader>
            ) : null}
            <CardContent className={cn("space-y-4", contentClassName)}>{children}</CardContent>
        </Card>
    );
}
