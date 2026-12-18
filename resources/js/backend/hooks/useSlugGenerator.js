import { useState } from "react";

export const createSlug = (value = "") => {
    return String(value)
        .toLowerCase()
        .trim()
        .replace(/['"]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
};

export const formatSlugInput = (value = "") => {
    return String(value)
        .toLowerCase()
        .replace(/['"]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+/, "");
};

export const useSlugGenerator = ({
    sourceField = "name",
    slugField = "slug",
    initialTouched = false,
} = {}) => {
    const [slugTouched, setSlugTouched] = useState(initialTouched);

    const createAutoSlug = (name, value) => {
        if (name !== sourceField || slugTouched) return null;

        return createSlug(value);
    };

    const formatSlugValue = (name, value) => {
        if (name !== slugField) return value;

        return formatSlugInput(value);
    };

    const markCustomSlug = (name) => {
        if (name === slugField) {
            setSlugTouched(true);
        }
    };

    return {
        createSlug,
        createAutoSlug,
        formatSlugInput,
        formatSlugValue,
        markCustomSlug,
        setSlugTouched,
        slugTouched,
    };
};
