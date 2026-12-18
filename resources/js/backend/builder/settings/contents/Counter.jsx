import createContentEditor from "../factory/createContentEditor";

export default createContentEditor({
    fields: [
        { name: "end", label: "Number", type: "number" },
        { name: "prefix", label: "Prefix (for example $)" },
        { name: "suffix", label: "Suffix (for example K+, %, +)" },
        { name: "label", label: "Label", type: "textarea" },
        { name: "decimals", label: "Decimal places (0–6)", type: "number" },
        { name: "useGrouping", label: "Thousands separators", type: "switch", default: true },
        { name: "animate", label: "Animate number", type: "switch", default: true },
        { name: "start", label: "Animation start number", type: "number" },
        { name: "duration", label: "Animation duration (ms)", type: "number" },
        {
            name: "trigger",
            label: "Start animation",
            type: "select",
            options: [
                { value: "viewport", label: "When visible" },
                { value: "load", label: "On page load" },
            ],
        },
    ],
});
