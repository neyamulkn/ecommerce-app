import { Skeleton } from "./skeleton";

export default function SkeletonTable({
    rows = 5,
    cols = 2,
    actions = 2,
    className = "h-4 w-32",
}) {
    return (
        <>
            {Array.from({ length: rows }).map((_, rowIndex) => (
                <tr key={`skeleton-row-${rowIndex}`} className="border-b">
                    {Array.from({ length: cols-1 }).map((_, colIndex) => (
                        <td key={`skeleton-col-${rowIndex}-${colIndex}`} className="px-4 py-3">
                            <Skeleton className={className} />
                        </td>
                    ))}
                    <td className="flex gap-1 text-right px-4 py-3 ">
                        {Array.from({ length: actions }).map((_, actionIndex) => (
                            <Skeleton key={`skeleton-action-${rowIndex}-${actionIndex}`} className="h-8 w-8 ml-auto" />
                        ))}
                    </td>
                </tr>
            ))}
        </>
    );
}
