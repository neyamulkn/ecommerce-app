import { useMemo } from "react";

export const ATTRIBUTE_TYPE_ORDERS = {
    featureFirst: [
        ["checkbox", "multi_select"],
        ["select", "radio"],
        ["text", "number", "date", "textarea"],
    ],
    selectionFirst: [
        ["select", "radio"],
        ["checkbox", "multi_select"],
        ["text", "number", "date", "textarea"],
    ],
    inputFirst: [
        ["text", "number", "date", "textarea"],
        ["select", "radio"],
        ["checkbox", "multi_select"],
    ],
};

const defaultTypeOrder = ATTRIBUTE_TYPE_ORDERS.featureFirst;

const defaultInputClassName = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-2.5 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const defaultErrorClassName = "mt-1 block text-xs text-red-600";
const columnClassNames = {
    1: "grid gap-3",
    2: "grid gap-3 md:grid-cols-2",
    3: "grid gap-3 md:grid-cols-2 xl:grid-cols-3",
    4: "grid gap-3 md:grid-cols-2 xl:grid-cols-4",
};

const idValue = (value) => (value === null || value === undefined ? "" : String(value));
const nullableId = (value) => (value ? Number(value) : null);
const truthyValue = (value) => value === true || value === 1 || value === "1" || value === "true";
const activeStatusValue = (value) => ![false, 0, "0", "false", "inactive"].includes(value);

const normalizeTypeOrder = (typeOrder) => {
    const order = Array.isArray(typeOrder) && typeOrder.length ? typeOrder : defaultTypeOrder;

    return order.map((item) => (Array.isArray(item) ? item : [item]));
};

const orderIndexForType = (type, groups) => {
    const index = groups.findIndex((group) => group.includes(type));

    return index === -1 ? groups.length : index;
};

const sortAttributes = (attributes, typeOrder) => {
    const groups = normalizeTypeOrder(typeOrder);

    return (attributes || [])
        .slice()
        .sort((a, b) => {
            const typeOrderDiff = orderIndexForType(a.type, groups) - orderIndexForType(b.type, groups);

            if (typeOrderDiff !== 0) return typeOrderDiff;

            return (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.name || "").localeCompare(String(b.name || ""));
        });
};

const filterAttributes = (attributes, showSection) =>
    (attributes || []).filter((attr) => {
        if (attr.status !== undefined && attr.status !== null && !activeStatusValue(attr.status)) return false;
        if (showSection === "listing") return truthyValue(attr.show_in_listing);
        if (showSection === "details") return truthyValue(attr.show_in_details);

        return true;
    });

const groupAttributes = (attributes, groupBy) => {
    if (!groupBy) {
        return [{ key: "__all", title: null, attributes }];
    }

    return attributes.reduce((groups, attr) => {
        const title = attr[groupBy] || "Other";
        const existing = groups.find((group) => group.title === title);

        if (existing) {
            existing.attributes.push(attr);
            return groups;
        }

        return [...groups, { key: String(title), title, attributes: [attr] }];
    }, []);
};

export default function AttributeFieldsGrid({
    attributes = [],
    values = [],
    onChange,
    typeOrder = defaultTypeOrder,
    columns = 3,
    groupBy = null,
    showGroupTitle = false,
    showSection = null,
    emptyText = "No attributes found.",
    fieldError,
    inputClassName = defaultInputClassName,
    errorClassName = defaultErrorClassName,
    gridClassName,
    cardClassName = "rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView",
}) {
    const orderedAttributes = useMemo(
        () => sortAttributes(filterAttributes(attributes, showSection), typeOrder),
        [attributes, showSection, typeOrder],
    );
    const groups = useMemo(() => groupAttributes(orderedAttributes, groupBy), [orderedAttributes, groupBy]);
    const resolvedGridClassName = gridClassName || columnClassNames[columns] || columnClassNames[3];

    const setAttributeRows = (attributeId, rows) => {
        if (!onChange) return;

        const rest = values.filter((value) => idValue(value.attribute_id) !== idValue(attributeId));
        onChange([...rest, ...rows]);
    };

    const setAttributeValue = (attributeId, optionId, value) => {
        const row = { attribute_id: attributeId, attribute_option_id: optionId ?? null, value: value ?? null };
        setAttributeRows(attributeId, optionId !== null || value ? [row] : []);
    };

    const toggleOptionValue = (attributeId, optionId) => {
        const existing = values.filter((value) => idValue(value.attribute_id) === idValue(attributeId));
        const hasOption = existing.some((value) => idValue(value.attribute_option_id) === idValue(optionId));
        const updated = hasOption
            ? existing.filter((value) => idValue(value.attribute_option_id) !== idValue(optionId))
            : [...existing, { attribute_id: attributeId, attribute_option_id: optionId, value: null }];

        setAttributeRows(attributeId, updated);
    };

    const getSingleValue = (attributeId) =>
        values.find((value) => idValue(value.attribute_id) === idValue(attributeId)) ?? null;

    const getOptionIds = (attributeId) =>
        values
            .filter((value) => idValue(value.attribute_id) === idValue(attributeId))
            .map((value) => idValue(value.attribute_option_id))
            .filter(Boolean);

    const getFieldError = (attr) => {
        if (!fieldError) return null;

        return fieldError(`attr_${attr.id}`);
    };

    if (!orderedAttributes.length) {
        return (
            <p className="rounded-br8 border border-dashed border-cGray200 bg-cGray50 px-4 py-5 text-sm text-cTextLightGray dark:border-cDarkCharcoal dark:bg-cDarkView">
                {emptyText}
            </p>
        );
    }

    return (
        <div className="space-y-5">
            {groups.map((group) => (
                <section key={group.key} className="space-y-3">
                    {showGroupTitle && group.title ? (
                        <div className="flex items-center justify-between gap-3 border-b border-cGray100 pb-2 dark:border-cDarkCharcoal">
                            <h3 className="text-fs14 font-semibold text-cGray800 dark:text-white">{group.title}</h3>
                            <span className="rounded-br8 bg-cGray100 px-2 py-0.5 text-xs text-cTextLightGray dark:bg-cDarkView">
                                {group.attributes.length}
                            </span>
                        </div>
                    ) : null}
                    <div className={resolvedGridClassName}>
                        {group.attributes.map((attr) => (
                            <AttributeFieldCard
                                key={attr.id}
                                attr={attr}
                                attrError={getFieldError(attr)}
                                cardClassName={cardClassName}
                                errorClassName={errorClassName}
                                inputClassName={inputClassName}
                                selectedIds={getOptionIds(attr.id)}
                                singleValue={getSingleValue(attr.id)}
                                setAttributeValue={setAttributeValue}
                                toggleOptionValue={toggleOptionValue}
                            />
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}

function AttributeFieldCard({
    attr,
    attrError,
    cardClassName,
    errorClassName,
    inputClassName,
    selectedIds,
    singleValue,
    setAttributeValue,
    toggleOptionValue,
}) {
    const isRequired = truthyValue(attr.is_required);
    const label = (
        <div className="mb-2">
            <span className="text-fs14 font-semibold text-cGray800 dark:text-white">
                {attr.name}
                {isRequired ? <span className="ml-1 text-red-500">*</span> : null}
            </span>
        </div>
    );
    const options = attr.options || [];

    if (attr.is_feature && attr.type === "checkbox") {
        return (
            <div className={cardClassName}>
                {label}
                {options.length === 0 ? (
                    <p className="text-sm text-cTextLightGray">No values added yet.</p>
                ) : (
                    <div className="space-y-2">
                        {options.map((option) => (
                            <CheckboxOption
                                key={option.id}
                                attr={attr}
                                option={option}
                                checked={selectedIds.includes(idValue(option.id))}
                                onChange={() => toggleOptionValue(attr.id, option.id)}
                            />
                        ))}
                    </div>
                )}
                {attrError ? <span className={errorClassName}>{attrError}</span> : null}
            </div>
        );
    }

    if (attr.type === "select") {
        return (
            <div className={cardClassName}>
                {label}
                <select
                    key={`attr-${attr.id}-${idValue(singleValue?.attribute_option_id)}-${options.length}`}
                    name={`attr_${attr.id}`}
                    required={isRequired}
                    data-error={`${attr.name} is required`}
                    className={inputClassName}
                    defaultValue={idValue(singleValue?.attribute_option_id)}
                    onChange={(event) => setAttributeValue(attr.id, nullableId(event.target.value), null)}
                >
                    <option value="">-- Select --</option>
                    {options.map((option) => (
                        <option key={option.id} value={idValue(option.id)}>{option.label}</option>
                    ))}
                </select>
                {attrError ? <span className={errorClassName}>{attrError}</span> : null}
            </div>
        );
    }

    if (attr.type === "radio") {
        const selectedId = idValue(singleValue?.attribute_option_id);

        return (
            <div className={cardClassName}>
                {label}
                <div className="space-y-2">
                    {options.map((option) => (
                        <label key={option.id} className="flex cursor-pointer items-center gap-2 text-sm text-cGray700 dark:text-cGray300">
                            <input
                                name={`attr_${attr.id}`}
                                type="radio"
                                required={isRequired}
                                data-error={`${attr.name} is required`}
                                className="accent-blue-600"
                                checked={selectedId === idValue(option.id)}
                                onChange={() => setAttributeValue(attr.id, option.id, null)}
                            />
                            <span>{option.label}</span>
                        </label>
                    ))}
                </div>
                {attrError ? <span className={errorClassName}>{attrError}</span> : null}
            </div>
        );
    }

    if (attr.type === "multi_select" || (attr.type === "checkbox" && !attr.is_feature)) {
        return (
            <div className={cardClassName}>
                {label}
                <div className="space-y-2">
                    {options.map((option) => (
                        <CheckboxOption
                            key={option.id}
                            attr={attr}
                            option={option}
                            checked={selectedIds.includes(idValue(option.id))}
                            onChange={() => toggleOptionValue(attr.id, option.id)}
                        />
                    ))}
                </div>
                {attrError ? <span className={errorClassName}>{attrError}</span> : null}
            </div>
        );
    }

    if (attr.type === "textarea") {
        return (
            <div className={cardClassName}>
                {label}
                <textarea
                    name={`attr_${attr.id}`}
                    required={isRequired}
                    data-error={`${attr.name} is required`}
                    className={inputClassName}
                    placeholder={attr.placeholder || ""}
                    value={singleValue?.value ?? ""}
                    onChange={(event) => setAttributeValue(attr.id, null, event.target.value || null)}
                />
                {attrError ? <span className={errorClassName}>{attrError}</span> : null}
            </div>
        );
    }

    if (attr.type === "text" || attr.type === "number" || attr.type === "date") {
        return (
            <div className={cardClassName}>
                {label}
                <input
                    name={`attr_${attr.id}`}
                    required={isRequired}
                    data-error={`${attr.name} is required`}
                    type={attr.type === "number" ? "number" : attr.type === "date" ? "date" : "text"}
                    className={inputClassName}
                    placeholder={attr.placeholder || ""}
                    value={singleValue?.value ?? ""}
                    onChange={(event) => setAttributeValue(attr.id, null, event.target.value || null)}
                />
                {attrError ? <span className={errorClassName}>{attrError}</span> : null}
            </div>
        );
    }

    return null;
}

function CheckboxOption({ attr, option, checked, onChange }) {
    const isRequired = truthyValue(attr.is_required);

    return (
        <label className="flex cursor-pointer items-center gap-2 text-sm text-cGray700 dark:text-cGray300">
            <input
                name={`attr_${attr.id}`}
                type="checkbox"
                className="accent-blue-600"
                required={isRequired}
                data-error={`${attr.name} is required`}
                checked={checked}
                onChange={onChange}
            />
            <span>{option.label}</span>
        </label>
    );
}
