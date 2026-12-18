const headline = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

const optionText = (option, key, includeLabels) => {
    if (option === null || option === undefined) return "";

    if (typeof option !== "object") {
        const value = String(option);
        return includeLabels && !Number.isInteger(Number(key)) ? `${headline(key)}: ${value}` : value;
    }

    const label =
        option.attributeName ??
        option.attribute_name ??
        option.attribute ??
        option.label_name ??
        (!Number.isInteger(Number(key)) ? key : "");
    const rawValue = option.value ?? option.name ?? option.label ?? option.option_value;
    const value =
        rawValue && typeof rawValue === "object"
            ? rawValue.name ?? rawValue.label ?? rawValue.value ?? rawValue.id
            : rawValue;

    if (value === null || value === undefined || value === "") return "";

    return includeLabels && label ? `${headline(label)}: ${value}` : String(value);
};

export const formatVariant = (variant, { includeLabels = false } = {}) => {
    if (!variant) return "";
    if (typeof variant !== "object") return String(variant);

    return Object.entries(variant)
        .map(([key, option]) => optionText(option, key, includeLabels))
        .filter(Boolean)
        .join(", ");
};
