export const isExplicitDottedKey = (key) => /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/.test(key);

export const normalizeTranslationKeyName = (key) => {
    const rawKey = String(key || "").trim();

    if (!rawKey) return "";
    if (isExplicitDottedKey(rawKey)) return rawKey;

    return rawKey
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .replace(/_+/g, "_");
};

export const composeTranslationKey = (key) => {
    const rawKey = normalizeTranslationKeyName(key);

    if (!rawKey) return "";
    return rawKey;
};

export const humanizeTranslationKey = (key) => {
    const normalizedKey = String(key || "").trim().split(".").pop() || "";

    if (!normalizedKey) return "";

    return normalizedKey
        .replace(/[_-]+/g, " ")
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .trim()
        .replace(/\s+/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
};
