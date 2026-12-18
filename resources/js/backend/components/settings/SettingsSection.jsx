import { cn } from "@backend/lib/utils";

export default function SettingsSection({
    title,
    description,
    badge,
    actions,
    children,
    className,
}) {
    return (
        <section className={cn("space-y-4", className)}>
            {title || description || badge || actions ? (
                <header className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                        {title ? (
                            <h2 className="text-[22px] font-bold tracking-[-0.02em] text-settings-ink">
                                {title}
                            </h2>
                        ) : null}
                        {description ? (
                            <p className="max-w-3xl text-sm text-settings-subtle">{description}</p>
                        ) : null}
                        {badge ? <div className="pt-1">{badge}</div> : null}
                    </div>
                    {actions ? <div className="shrink-0">{actions}</div> : null}
                </header>
            ) : null}
            {children}
        </section>
    );
}
