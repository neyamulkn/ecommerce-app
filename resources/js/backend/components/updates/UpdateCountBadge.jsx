export default function UpdateCountBadge({ count }) {
    if (!count) return null;

    return (
        <span
            title={`${count} compatible ${count === 1 ? "update" : "updates"} available`}
            aria-label={`${count} updates available`}
            className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 px-1.5 text-[11px] font-semibold leading-none text-indigo-700"
        >
            {count}
        </span>
    );
}
