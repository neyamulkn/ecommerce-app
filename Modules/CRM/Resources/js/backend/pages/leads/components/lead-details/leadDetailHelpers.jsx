import { toOptions } from "../../../../utils/crmFormatters";

export function selectOptions(values = []) {
    return [{ value: "", label: "Select" }, ...toOptions(values)];
}

export function permissionsFor(can, entity, prefix = "crm") {
    return {
        create: can(`${prefix}-${entity}-create`),
        edit: can(`${prefix}-${entity}-edit`),
        delete: can(`${prefix}-${entity}-delete`),
    };
}

export function minEditableDatetime(value, toDatetimeLocal) {
    const savedDate = new Date(value);

    if (Number.isNaN(savedDate.getTime())) {
        return "now";
    }

    return savedDate < new Date() ? toDatetimeLocal(value) || "now" : "now";
}

export function normalizeList(value) {
    if (Array.isArray(value)) {
        return value;
    }

    if (value === undefined || value === null || value === "") {
        return [];
    }

    return [value];
}

export function uniqueIds(values = []) {
    return Array.from(new Set(
        normalizeList(values)
            .map((value) => value === undefined || value === null ? "" : String(value))
            .filter(Boolean)
    ));
}

export function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
