const DATE_OPTIONS = [
    { value: "today", label: "Today" },
    { value: "last_7_days", label: "Last 7 days" },
    { value: "last_30_days", label: "Last 30 days" },
    { value: "last_90_days", label: "Last 90 days" },
    { value: "this_month", label: "This month" },
    { value: "custom", label: "Custom range" },
];

export function taskPerformanceFilterFields(filters, search = false) {
    return [
        ...(search ? [{ name: "search", type: "search", placeholder: "Search staff name or email...", showInToolbar: true }] : []),
        { name: "date_range", type: "select", placeholder: "Created Date: All Time", options: DATE_OPTIONS, showInToolbar: true },
        ...(filters.date_range === "custom" ? [
            { name: "from_date", type: "date", placeholder: "From", max: filters.to_date || undefined, showInToolbar: true },
            { name: "to_date", type: "date", placeholder: "To", min: filters.from_date || undefined, showInToolbar: true },
        ] : []),
    ];
}

export function taskPerformanceDateQuery(filters = {}) {
    const query = new URLSearchParams();
    for (const key of ["date_range", "from_date", "to_date"]) {
        if (filters[key]) query.set(key, filters[key]);
    }
    return query.size ? `?${query}` : "";
}
