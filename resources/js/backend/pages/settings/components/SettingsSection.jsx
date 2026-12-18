import { cn } from "@backend/lib/utils";

import SectionHeader from "./SectionHeader";

export default function SettingsSection({
    title,
    description,
    badge,
    actions,
    children,
    className,
}) {
    return (
        <section className={cn("space-y-5", className)}>
            <SectionHeader
                title={title}
                description={description}
                badge={badge}
                actions={actions}
            />
            {children}
        </section>
    );
}
