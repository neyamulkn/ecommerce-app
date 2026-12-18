const closedStages = ["converted", "won", "lost"];

export function leadListFilterValue(filters) {
    if (filters.status === "lost") return "lost";
    if (["converted", "won"].includes(filters.status)) return "converted";
    if (filters.status) return `stage:${filters.status}`;
    return filters.lead_scope === "all" ? "" : (filters.lead_scope || "");
}

export function normalizeLeadListFilters(filters) {
    const { lead_filter: selection, ...normalized } = filters;

    if (selection !== undefined) {
        if (selection.startsWith("stage:")) {
            normalized.status = selection.slice(6);
            normalized.lead_scope = "active";
        } else {
            normalized.lead_scope = ["active", "converted", "lost"].includes(selection) ? selection : "all";
            normalized.status = "";
        }
    }

    if (normalized.lead_scope === "active" && closedStages.includes(normalized.status)) {
        normalized.lead_scope = normalized.status === "lost" ? "lost" : "converted";
    }

    if (selection !== undefined && ["converted", "lost"].includes(normalized.lead_scope)) {
        normalized.follow_up_timing = "";
    }

    return normalized;
}
