export default function TranslationFilters({
    search,
    group,
    type,
    groupOptions,
    onSearchChange,
    onGroupChange,
    onTypeChange,
}) {
    return (
        <div className="mb-4 rounded border bg-white px-2 pt-4">
            <div className="mb-4 flex flex-wrap gap-4">
                <input
                    className="max-w-50 flex-1 rounded border px-2 py-1"
                    placeholder="Search by key & value..."
                    name="key"
                    value={search}
                    onChange={(event) => onSearchChange(event.target.value)}
                />
                <select
                    name="group"
                    className="max-w-50 flex-1 rounded border px-2 py-1"
                    value={group}
                    onChange={(event) => onGroupChange(event.target.value)}
                >
                    {groupOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
                <select
                    name="type"
                    className="max-w-50 flex-1 rounded border px-2 py-1"
                    value={type}
                    onChange={(event) => onTypeChange(event.target.value)}
                >
                    <option value="">All text</option>
                    <option value="not_translated">Not translated</option>
                    <option value="translated">Translated</option>
                </select>
            </div>
        </div>
    );
}
