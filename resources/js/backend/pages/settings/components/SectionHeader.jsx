import { cn } from "@backend/lib/utils";

export default function SectionHeader({
    title,
    description,
    badge,
    actions,
    className,
    titleClassName,
}) {
    if (!title && !description && !badge && !actions) {
        return null;
    }

    return (
        <header
            className={cn(
                "flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/70",
                "bg-settings-surface/85 p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.65)]",
                className
            )}
        >
            <div className="space-y-2">
                {title ? (
                    <h2
                        className={cn(
                            "text-xl font-semibold tracking-[-0.015em] text-settings-ink md:text-2xl",
                            titleClassName
                        )}
                    >
                        {title}
                    </h2>
                ) : null}
                {description ? (
                    <p className="max-w-3xl text-sm leading-relaxed text-settings-subtle">
                        {description}
                    </p>
                ) : null}
                {badge ? <div className="pt-1">{badge}</div> : null}
            </div>
            {actions ? <div className="shrink-0">{actions}</div> : null}
        </header>
    );
}
