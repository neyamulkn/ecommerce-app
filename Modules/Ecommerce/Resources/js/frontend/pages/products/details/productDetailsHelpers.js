export const titleCase = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replaceAll("-", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export const valueId = (value) =>
    String(value?.id ?? value?.name ?? value ?? "").toLowerCase();
