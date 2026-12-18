import { cn } from "@/backend/lib/utils";

export default function FormSection({ title, children, className = "", headerClassName = "", bodyClassName = "" }) {
    return (
        <section
            className={cn(
                "rounded-br12 border common-border-color bg-white shadow-sales-report dark:bg-cDarkView",
                className
            )}
        >
            {title ? (
                <div className={cn("border-b common-border-color px-4 py-3", headerClassName)}>
                    <h2 className="capitalize text-md-semibold text-cGray800 dark:text-white">{title}</h2>
                </div>
            ) : null}
            <div className={cn("flex flex-col gap-y-4 px-4 py-4", bodyClassName)}>{children}</div>
        </section>
    );
}
