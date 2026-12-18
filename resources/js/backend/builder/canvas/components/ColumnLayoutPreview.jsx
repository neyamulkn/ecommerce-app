export default function ColumnLayoutPreview({ widths = [], className = '' }) {
    return (
        <span
            aria-hidden="true"
            className={`flex h-8 w-full gap-1 rounded border border-gray-200 bg-gray-50 p-1 ${className}`}
        >
            {widths.map((width, index) => (
                <span
                    key={`${width}-${index}`}
                    className="min-w-1 rounded-sm bg-blue-100 ring-1 ring-inset ring-blue-200"
                    style={{ flexBasis: width, flexGrow: 0, flexShrink: 1 }}
                />
            ))}
        </span>
    );
}
