import { Card } from "@backend/components/ui/card";
import { cn } from "@backend/lib/utils";

export default function SettingsCard({
    title,

    children,
    className,
    contentClassName,
}) {
    return (
        <Card
            className={cn(
                "relative overflow-hidden border border-border/70 ",
                "shadow-[0_12px_32px_-26px_rgba(15,23,42,0.5)] transition-all duration-200 py-0",
                "hover:-translate-y-0.5 hover:shadow-[0_18px_45px_-30px_rgba(15,23,42,0.55)] gap-0",
                className
            )}
        >
            {/* <div className="absolute inset-x-0 top-0 h-0.75 bg-linear-to-r from-settings-brand via-settings-teal to-settings-brand-soft" /> */}
            {title ? <h6 className="font-medium border-b px-4 py-2">{title}</h6> : null}
            <div className={cn("p-4 flex flex-col gap-4", contentClassName)}>{children}</div>
        </Card>
    );
}
