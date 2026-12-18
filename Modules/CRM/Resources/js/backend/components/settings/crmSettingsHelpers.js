export function defaultStageForm() {
    return {
        name: "",
        color: "",
        sort_order: "",
        is_default: false,
        is_won: false,
        is_lost: false,
    };
}

export function groupOptions(rows) {
    return rows.reduce((groups, row) => {
        groups[row.group] = [...(groups[row.group] || []), row];
        return groups;
    }, {});
}

export function leadStages(rows) {
    return rows
        .filter((row) => row.entity_type === "lead")
        .sort((first, second) => Number(first.sort_order || 0) - Number(second.sort_order || 0));
}

export function nextSortOrder(rows) {
    return rows.reduce((max, row) => Math.max(max, Number(row.sort_order || 0)), 0) + 1;
}

export function slugify(value) {
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

export function stagePayload(values, overrides = {}) {
    const key = overrides.key || values.key || slugify(overrides.name || values.name || "");
    const name = overrides.name || values.name || "";
    const flags = inferStageFlags({ ...values, key, name });

    return {
        entity_type: "lead",
        key,
        name,
        color: values.color || null,
        is_default: Boolean(overrides.is_default ?? values.is_default),
        is_won: flags.is_won,
        is_lost: flags.is_lost,
        show_in_summary: Boolean(overrides.show_in_summary ?? values.show_in_summary),
        sort_order: Number(overrides.sort_order ?? values.sort_order ?? 0),
        metadata: {},
    };
}

export function inferStageFlags(stage) {
    const value = `${stage.key || ""} ${stage.name || ""}`.toLowerCase();
    const isLost = Boolean(stage.is_lost) || value.includes("lost");
    const isWon = !isLost && (Boolean(stage.is_won) || value.includes("won") || value.includes("converted"));

    return {
        is_won: isWon,
        is_lost: isLost,
    };
}

export function setNestedValue(setSettings, path, value) {
    setSettings((current) => {
        const next = { ...(current || {}) };
        let cursor = next;

        path.forEach((segment, index) => {
            if (index === path.length - 1) {
                cursor[segment] = value;
                return;
            }

            cursor[segment] = { ...(cursor[segment] || {}) };
            cursor = cursor[segment];
        });

        return next;
    });
}
