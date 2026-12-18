/**
 * DynamicAttributeForm
 *
 * Renders a set of dynamic attribute fields based on attribute definitions
 * loaded from the API (module_key-scoped).
 *
 * Props:
 *   attributes  – Array of attribute objects (from GET /attributes?module_key=X)
 *   values      – Current values: [{ attribute_id, attribute_option_id, value }]
 *   onChange    – (newValues) => void  — called on every change
 *   showSection – 'listing' | 'details' | null  — filter by show_in_listing / show_in_details
 */
export default function DynamicAttributeForm({ attributes = [], values = [], onChange, showSection = null }) {
    // Build a lookup: attribute_id → current rows
    const valueMap = values.reduce((acc, v) => {
        acc[v.attribute_id] = acc[v.attribute_id] || [];
        acc[v.attribute_id].push(v);
        return acc;
    }, {});

    function updateValues(attributeId, newRows) {
        const filtered = values.filter((v) => v.attribute_id !== attributeId);
        onChange([...filtered, ...newRows]);
    }

    function getSingleValue(attributeId) {
        return valueMap[attributeId]?.[0] ?? null;
    }

    function getOptionIds(attributeId) {
        return (valueMap[attributeId] || []).map((v) => v.attribute_option_id).filter(Boolean);
    }

    // Filter by section visibility
    const visibleAttrs = attributes.filter((attr) => {
        if (!attr.status) return false;
        if (showSection === "listing") return attr.show_in_listing;
        if (showSection === "details") return attr.show_in_details;
        return true;
    });

    // Group by group_name
    const grouped = visibleAttrs.reduce((acc, attr) => {
        const key = attr.group_name || "__ungrouped";
        acc[key] = acc[key] || [];
        acc[key].push(attr);
        return acc;
    }, {});

    if (visibleAttrs.length === 0) return null;

    return (
        <div className="space-y-6">
            {Object.entries(grouped).map(([groupName, attrs]) => (
                <fieldset key={groupName} className="space-y-4">
                    {groupName !== "__ungrouped" && (
                        <legend className="text-sm font-semibold text-slate-700 border-b pb-1 w-full">
                            {groupName}
                        </legend>
                    )}

                    {/* Feature/amenity checkboxes rendered as a grid */}
                    {attrs.some((a) => a.is_feature && a.type === "checkbox") && (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                            {attrs
                                .filter((a) => a.is_feature && a.type === "checkbox")
                                .map((attr) => {
                                    const checked = !!valueMap[attr.id]?.length;
                                    return (
                                        <label
                                            key={attr.id}
                                            className={`flex cursor-pointer items-center gap-2 rounded border px-3 py-2 text-sm transition-colors ${
                                                checked ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 hover:border-slate-300"
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                className="h-3.5 w-3.5 accent-blue-600"
                                                checked={checked}
                                                onChange={(e) =>
                                                    updateValues(attr.id, e.target.checked ? [{ attribute_id: attr.id, attribute_option_id: null, value: null }] : [])
                                                }
                                            />
                                            {attr.name}
                                            {attr.is_required && <span className="ml-auto text-red-400">*</span>}
                                        </label>
                                    );
                                })}
                        </div>
                    )}

                    {/* Non-amenity fields */}
                    {attrs
                        .filter((a) => !(a.is_feature && a.type === "checkbox"))
                        .map((attr) => (
                            <AttributeField
                                key={attr.id}
                                attr={attr}
                                singleValue={getSingleValue(attr.id)}
                                selectedOptionIds={getOptionIds(attr.id)}
                                onUpdate={(newRows) => updateValues(attr.id, newRows)}
                            />
                        ))}
                </fieldset>
            ))}
        </div>
    );
}

function AttributeField({ attr, singleValue, selectedOptionIds, onUpdate }) {
    const label = (
        <label className="mb-1 block text-sm font-medium text-slate-700">
            {attr.name}
            {attr.is_required && <span className="ml-1 text-red-500">*</span>}
        </label>
    );

    const inputClass = "w-full rounded border px-3 py-2 text-sm outline-none focus:border-blue-500";

    switch (attr.type) {
        case "text":
        case "date":
            return (
                <div>
                    {label}
                    <input
                        type={attr.type === "date" ? "date" : "text"}
                        className={inputClass}
                        placeholder={attr.placeholder || ""}
                        value={singleValue?.value ?? attr.default_value ?? ""}
                        onChange={(e) =>
                            onUpdate([{ attribute_id: attr.id, attribute_option_id: null, value: e.target.value }])
                        }
                    />
                </div>
            );

        case "textarea":
            return (
                <div>
                    {label}
                    <textarea
                        rows={3}
                        className={inputClass}
                        placeholder={attr.placeholder || ""}
                        value={singleValue?.value ?? attr.default_value ?? ""}
                        onChange={(e) =>
                            onUpdate([{ attribute_id: attr.id, attribute_option_id: null, value: e.target.value }])
                        }
                    />
                </div>
            );

        case "number":
            return (
                <div>
                    {label}
                    <input
                        type="number"
                        className={inputClass}
                        placeholder={attr.placeholder || ""}
                        value={singleValue?.value ?? attr.default_value ?? ""}
                        onChange={(e) =>
                            onUpdate([{ attribute_id: attr.id, attribute_option_id: null, value: e.target.value }])
                        }
                    />
                </div>
            );

        case "select":
            return (
                <div>
                    {label}
                    <select
                        className={inputClass}
                        value={singleValue?.attribute_option_id ?? ""}
                        onChange={(e) => {
                            const optId = e.target.value ? parseInt(e.target.value) : null;
                            onUpdate(optId ? [{ attribute_id: attr.id, attribute_option_id: optId, value: null }] : []);
                        }}
                    >
                        <option value="">{attr.placeholder || `Select ${attr.name}...`}</option>
                        {(attr.options || []).map((opt) => (
                            <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                    </select>
                </div>
            );

        case "radio":
            return (
                <div>
                    {label}
                    <div className="flex flex-wrap gap-3">
                        {(attr.options || []).map((opt) => (
                            <label key={opt.id} className="flex cursor-pointer items-center gap-1.5 text-sm">
                                <input
                                    type="radio"
                                    name={`attr_${attr.id}`}
                                    className="accent-blue-600"
                                    checked={singleValue?.attribute_option_id === opt.id}
                                    onChange={() =>
                                        onUpdate([{ attribute_id: attr.id, attribute_option_id: opt.id, value: null }])
                                    }
                                />
                                {opt.label}
                            </label>
                        ))}
                    </div>
                </div>
            );

        case "checkbox":
            return (
                <div>
                    {label}
                    <div className="flex flex-wrap gap-3">
                        {(attr.options || []).map((opt) => {
                            const checked = selectedOptionIds.includes(opt.id);
                            return (
                                <label key={opt.id} className="flex cursor-pointer items-center gap-1.5 text-sm">
                                    <input
                                        type="checkbox"
                                        className="accent-blue-600"
                                        checked={checked}
                                        onChange={(e) => {
                                            const current = selectedOptionIds;
                                            const next = e.target.checked
                                                ? [...current, opt.id]
                                                : current.filter((id) => id !== opt.id);
                                            onUpdate(next.map((id) => ({ attribute_id: attr.id, attribute_option_id: id, value: null })));
                                        }}
                                    />
                                    {opt.label}
                                </label>
                            );
                        })}
                    </div>
                </div>
            );

        case "multi_select":
            return (
                <div>
                    {label}
                    <select
                        multiple
                        className={`${inputClass} min-h-[100px]`}
                        value={selectedOptionIds.map(String)}
                        onChange={(e) => {
                            const selected = Array.from(e.target.selectedOptions).map((o) => parseInt(o.value));
                            onUpdate(selected.map((id) => ({ attribute_id: attr.id, attribute_option_id: id, value: null })));
                        }}
                    >
                        {(attr.options || []).map((opt) => (
                            <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                    </select>
                    <p className="mt-0.5 text-xs text-slate-400">Hold Ctrl / Cmd to select multiple</p>
                </div>
            );

        case "file":
            return (
                <div>
                    {label}
                    <input
                        type="file"
                        className="w-full text-sm text-slate-600 file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium"
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) onUpdate([{ attribute_id: attr.id, attribute_option_id: null, value: file.name }]);
                        }}
                    />
                </div>
            );

        default:
            return null;
    }
}
