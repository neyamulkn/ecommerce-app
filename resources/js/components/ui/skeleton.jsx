import { cn } from "@backend/lib/utils"

function Skeleton({
  className,
  ...props
}) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-700/50", className)}
      {...props} />
  );
}

export { Skeleton }
