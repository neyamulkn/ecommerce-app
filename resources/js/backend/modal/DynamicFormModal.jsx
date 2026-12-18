import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import DateRangeInput from "@backend/components/input/DateRangeInput";
import LocationSelect from "@backend/components/input/LocationSelect";
import ModuleSelect from "@backend/components/input/ModuleSelect";
import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import RelatedRecordSelect from "@backend/components/input/RelatedRecordSelect";
import SearchableSelect from "@backend/components/input/SearchableSelect";
import StaffSelect from "@backend/components/input/StaffSelect";
import TagsInput from "@backend/components/input/TagsInput";
import TimezoneSelect from "@backend/components/input/TimezoneSelect";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { IconManager } from "@backend/modal/IconManager";
import { getAdminDateInputValue, getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";
export function DynamicFormModal({
    modalFormContent,
    setModalFormContent,
    submitModalForm,
    isFetching = false,
}) {
    const {
        mode,
        modalOpen = true,
        title,
        description,
        fields = [],
        initialData = {},
        inputValues: rawInputValues,
        buttonName = "Submit",
        loading,
        maxWidth,
        formClassName,
        formColumns = 1,
        onValuesChange,
        beforeFields,
    } = modalFormContent;
    // Guard against both undefined (not yet seeded) and null, not just undefined —
    // a plain default parameter only covers the former, and every field renderer
    // below reads inputValues[field.name] without its own null check.
    const inputValues = rawInputValues || {};
    const formRef = useRef();
    const [filePreviews, setFilePreviews] = useState({});
    const [iconPickerField, setIconPickerField] = useState(null);
    const { errors, setErrors, validateAllInputs, validateField } = useValidatorHook(formRef, [
        modalOpen,
        fields,
    ]); //here [modalOpen, fields] use only modal form if instantly validator not nor
    // reset modal Data when modal open
    useEffect(() => {
        setErrors({});
        const initial = {};
        fields.forEach((f) => {
            initial[f.name] =
                initialData?.[f.name] ??
                f.default ??
                (["checkbox", "multi-select", "tags-input"].includes(f.type) ? [] : "");
            if (f.type === "datetime-local" && initial[f.name]) {
                initial[f.name] = getDateTimeInputValue(initial[f.name]);
            }
            if (f.type === "module-record-select") {
                const sourceField = f.sourceField || f.name;
                const recordIdField = f.recordIdField || "related_id";

                initial[sourceField] = initialData?.[sourceField] ?? f.default ?? "";
                initial[recordIdField] = initialData?.[recordIdField] ?? "";
            }
            if (f.removeName) {
                initial[f.removeName] = initialData?.[f.removeName] ?? false;
            }
            if (f.type === "date-range") {
                const endKey = f.endName || `${f.name}_end`;
                initial[endKey] = initialData?.[endKey] ?? f.defaultEnd ?? "";
            }
        });
        setFilePreviews({});
        setModalFormContent((prev) => ({ ...prev, inputValues: initial })); //set initial value
    }, [modalOpen]);

    useEffect(() => {
        return () => {
            Object.values(filePreviews).forEach((url) => URL.revokeObjectURL(url));
        };
    }, [filePreviews]);

    const renderField = (field) => {
        const commonProps = {
            name: field.name,
            required: field.required,
            min: resolveTemporalConstraint(field.min, field.type),
            max: field.max,
            step: field.step,
            minLength: field.minLength,
            maxLength: field.maxLength,
            pattern: field.pattern,
            placeholder: field.placeholder,
            className: `common-input-text w-full text-sm border p-2 rounded-md ${errors[field.name] ? "border-red-500 bg-red-50" : "border-gray-200"}`,
        };

        switch (field.type) {
            case "date-range": {
                const endKey = field.endName || `${field.name}_end`;
                return (
                    <DateRangeInput
                        noLabel
                        name={field.name}
                        endName={endKey}
                        required={field.required}
                        minDate={field.min}
                        maxDate={field.max}
                        placeholder={field.placeholder}
                        value={{ start: inputValues[field.name], end: inputValues[endKey] }}
                        onChange={({ start, end }) => handleDateRangeChange(field, start, end)}
                    />
                );
            }

            case "text":
            case "url":
            case "number":
            case "email":
            case "password":
            case "date":
            case "time":
            case "datetime-local":
                return (
                    <input
                        type={field.type}
                        {...commonProps}
                        value={inputValues[field.name] || ""}
                        onChange={(e) =>
                            handleChange(
                                field.name,
                                normalizeFieldValue(field, e.target.value, "change")
                            )
                        }
                    />
                );

            case "color": {
                const colorValue = /^#[0-9a-f]{6}$/i.test(inputValues[field.name] || "")
                    ? inputValues[field.name]
                    : field.default || "#64748b";

                return (
                    <div
                        className={`flex h-[38px] items-center gap-2 rounded-md border px-2 ${errors[field.name] ? "border-red-500 bg-red-50" : "border-gray-200"}`}
                    >
                        <input
                            type="color"
                            aria-label={`Choose ${field.label || "color"}`}
                            value={colorValue}
                            onChange={(event) => handleChange(field.name, event.target.value)}
                            className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        <input
                            {...commonProps}
                            type="text"
                            value={inputValues[field.name] || ""}
                            onChange={(event) => handleChange(field.name, event.target.value)}
                            className="min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-sm uppercase outline-none"
                        />
                    </div>
                );
            }

            case "textarea":
                return (
                    <textarea
                        {...commonProps}
                        rows={field.rows || 1}
                        value={inputValues[field.name] || ""}
                        onChange={(e) =>
                            handleChange(
                                field.name,
                                normalizeFieldValue(field, e.target.value, "change")
                            )
                        }
                    />
                );

            case "select":
                return (
                    <div className="relative">
                        <select
                            value={
                                inputValues[field.name] === undefined ||
                                inputValues[field.name] === null
                                    ? ""
                                    : String(inputValues[field.name])
                            }
                            className={`${commonProps.className} appearance-none pr-9`}
                            onChange={(e) => handleChange(field.name, e.target.value)}
                        >
                            {field.options.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
                    </div>
                );

            case "timezone-select":
                return (
                <TimezoneSelect
                    label=""
                    name={field.name}
                    required={field.required}
                        value={inputValues[field.name] || ""}
                        placeholder={field.placeholder || "Use browser or business timezone"}
                        isCloseable={!field.required}
                        error={Boolean(errors[field.name])}
                        onChange={(value) => handleChange(field.name, value)}
                    />
                );

            case "multi-select":
                return (
                    <MultiSelectDropdown
                        name={field.name}
                        required={field.required}
                        value={inputValues[field.name]}
                        options={field.options || []}
                        placeholder={field.placeholder || "Select options"}
                        searchPlaceholder={field.searchPlaceholder || "Search..."}
                        emptyText={field.emptyMessage || "No options found."}
                        error={errors[field.name]}
                        onChange={(value) => handleChange(field.name, value)}
                    />
                );

            case "module-select":
                return (
                    <ModuleSelect
                        name={field.name}
                        required={field.required}
                        multiple={field.multiple}
                        value={inputValues[field.name]}
                        options={field.options}
                        customOptions={field.customOptions}
                        fallbackOptions={field.fallbackOptions}
                        includeCustom={field.includeCustom ?? true}
                        includeInstalled={field.includeInstalled ?? true}
                        scopePath={field.scopePath || ""}
                        placeholder={field.placeholder || "Select module"}
                        className={commonProps.className}
                        disabled={field.disabled}
                        onChange={(value) => handleChange(field.name, value)}
                    />
                );

            case "module-record-select": {
                const sourceField = field.sourceField || field.name;
                const recordIdField = field.recordIdField || "related_id";
                const hasError = errors[sourceField] || errors[recordIdField] || errors[field.name];

                return (
                    <div>
                        <input
                            type="hidden"
                            name={sourceField}
                            required={field.required}
                            value={inputValues[sourceField] || ""}
                            data-error={field.typeErrorMessage || field.errorMessage}
                            readOnly
                        />
                        <input
                            type="hidden"
                            name={recordIdField}
                            required={field.required}
                            value={inputValues[recordIdField] || ""}
                            data-error={field.recordErrorMessage || field.errorMessage}
                            readOnly
                        />
                        <RelatedRecordSelect
                            disabled={field.disabled}
                            emptyText={field.emptyMessage}
                            recordPlaceholder={field.recordPlaceholder}
                            recordSearchPlaceholder={field.recordSearchPlaceholder}
                            value={inputValues[recordIdField] || ""}
                            sourceKey={inputValues[sourceField] || ""}
                            showSourceSelect={field.showSourceSelect ?? true}
                            sourceOptions={field.sourceOptions}
                            sourcePlaceholder={field.placeholder || "Select record source"}
                            className={"grid-cols-2"}
                            onChange={(value) => handleChange(recordIdField, value)}
                            onSourceChange={(value) => handleChange(sourceField, value)}
                        />
                    </div>
                );
            }

            case "tags-input":
                return (
                    <TagsInput
                        canEdit
                        allowCreate={field.allowCreate ?? true}
                        value={
                            Array.isArray(inputValues[field.name]) ? inputValues[field.name] : []
                        }
                        options={field.options || []}
                        className={`rounded-md border bg-white px-2 p-1 ${errors[field.name] ? "border-red-500 bg-red-50" : "border-gray-200"}`}
                        createButtonLabel={field.createButtonLabel || "Add tag"}
                        emptyText={field.emptyMessage || ""}
                        mode={field.mode || "inline"}
                        placeholder={field.placeholder || "Search or create tag..."}
                        labelKey={field.labelKey || "label"}
                        valueKey={field.valueKey || "value"}
                        outputFormat={field.outputFormat || "value"}
                        onChange={(value) => handleChange(field.name, value)}
                    />
                );

            case "searchable-select":
                return (
                    <div>
                        <input
                            type="hidden"
                            name={field.name}
                            required={field.required}
                            value={inputValues[field.name] || ""}
                            data-error={field.errorMessage}
                            readOnly
                        />
                        <SearchableSelect
                            value={inputValues[field.name] || ""}
                            options={field.options || []}
                            disabled={field.disabled}
                            placeholder={field.placeholder || "Select option"}
                            searchPlaceholder={field.searchPlaceholder || "Search..."}
                            emptyText={field.emptyMessage || "No options found"}
                            clearable={field.clearable ?? true}
                            className={
                                errors[field.name]
                                    ? "rounded-md border border-red-500 bg-red-50"
                                    : ""
                            }
                            onChange={(value) => handleChange(field.name, value)}
                        />
                    </div>
                );

            case "staff-select":
                return (
                    <div>
                        <input
                            type="hidden"
                            name={field.name}
                            required={field.required}
                            value={inputValues[field.name] || ""}
                            readOnly
                        />
                        <StaffSelect
                            value={inputValues[field.name] || ""}
                            initialOptions={field.options || []}
                            endpoint={null}
                            remoteSearch={false}
                            placeholder={field.placeholder || "Search and select staff"}
                            triggerClassName={
                                errors[field.name] ? "border-red-500 bg-red-50" : "border-gray-200"
                            }
                            onChange={(value) => handleChange(field.name, value)}
                        />
                    </div>
                );

            case "async-searchable-select":
                return (
                    <div>
                        <input
                            type="hidden"
                            name={field.name}
                            required={field.required}
                            value={inputValues[field.name] || ""}
                            data-error={field.errorMessage}
                            readOnly
                        />
                        <AsyncSearchableSelect
                            endpoint={field.endpoint}
                            value={inputValues[field.name] || ""}
                            initialOptions={field.initialOptions || field.options || []}
                            remoteSearch={field.remoteSearch ?? true}
                            params={field.params}
                            valueKey={field.valueKey || "value"}
                            labelKey={field.labelKey || "label"}
                            descriptionKey={field.descriptionKey || "description"}
                            selectedParam={field.selectedParam || "selected_id"}
                            placeholder={field.placeholder || "Select option"}
                            searchPlaceholder={field.searchPlaceholder || "Search..."}
                            emptyText={field.emptyMessage || "No options found"}
                            loadingText={field.loadingText || "Searching..."}
                            limit={field.limit || 50}
                            debounceMs={field.searchDebounceMs || 300}
                            minSearchLength={field.minSearchLength ?? 0}
                            clearable={field.clearable ?? true}
                            className={
                                errors[field.name]
                                    ? "rounded-md border border-red-500 bg-red-50"
                                    : ""
                            }
                            onChange={(value) => handleChange(field.name, value)}
                        />
                    </div>
                );

            case "location-select":
            case "country-select":
            case "state-select":
            case "district-select":
            case "city-select":
            case "area-select":
                return (
                    <div>
                        <input
                            type="hidden"
                            name={field.name}
                            required={field.required}
                            value={inputValues[field.name] || ""}
                            data-error={field.errorMessage}
                            readOnly
                        />
                        <LocationSelect
                            type={resolveLocationType(field)}
                            module={field.module || "all"}
                            parent_id={field.parent_id || inputValues[field.parentField] || ""}
                            value={inputValues[field.name] || ""}
                            valueMode={field.valueMode || "id"}
                            initialLocation={field.initialLocation}
                            disabled={field.disabled}
                            clearable={field.clearable ?? true}
                            placeholder={field.placeholder}
                            searchPlaceholder={field.searchPlaceholder}
                            emptyText={field.emptyMessage}
                            loadingText={field.loadingText}
                            triggerClassName={errors[field.name] ? "border-red-500 bg-red-50" : ""}
                            onChange={(value, raw) => handleLocationChange(field, value, raw)}
                        />
                    </div>
                );

            case "icon": {
                const selectedIcon = inputValues[field.name] || field.defaultIcon || "";

                return (
                    <div
                        className={`flex h-[38px] items-center gap-2 rounded-md border px-2 ${errors[field.name] ? "border-red-500 bg-red-50" : "border-gray-200"}`}
                    >
                        <div className="flex size-7 shrink-0 items-center justify-center rounded border bg-gray-50 text-gray-700">
                            {selectedIcon ? (
                                <DynamicIcon name={selectedIcon} size={18} />
                            ) : (
                                <span className="text-xs text-gray-400">Icon</span>
                            )}
                        </div>
                        <input
                            type="hidden"
                            name={field.name}
                            required={field.required}
                            value={selectedIcon}
                            readOnly
                        />
                        <div className="min-w-0 flex-1">
                            <div
                                className={
                                    selectedIcon
                                        ? "truncate text-sm text-gray-800"
                                        : "truncate text-sm text-gray-400"
                                }
                            >
                                {selectedIcon || field.placeholder || "No icon selected"}
                            </div>
                        </div>
                        {selectedIcon && (
                            <Button
                                type="button"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => handleChange(field.name, "")}
                            >
                                Clear
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant="outline"
                            className="h-7 px-3 text-xs"
                            onClick={() => setIconPickerField(field.name)}
                        >
                            Select
                        </Button>
                    </div>
                );
            }

            case "checkbox":
                return (
                    <div
                        className={`flex flex-wrap gap-3 rounded-md border p-1 ${errors[field.name] ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50/50"}`}
                    >
                        {field.options.map((opt) => {
                            return (
                                <label
                                    key={opt.value}
                                    className="group flex cursor-pointer items-center gap-2 rounded px-1.5 py-1"
                                >
                                    <input
                                        type="checkbox"
                                        name={field.name}
                                        checked={
                                            Array.isArray(inputValues[field.name]) &&
                                            inputValues[field.name].includes(opt.value)
                                        }
                                        required={field.required}
                                        onChange={(e) => {
                                            const currentValues = Array.isArray(
                                                inputValues[field.name]
                                            )
                                                ? inputValues[field.name]
                                                : [];
                                            const nextValues = e.target.checked
                                                ? [...currentValues, opt.value]
                                                : currentValues.filter((v) => v !== opt.value);
                                            handleChange(field.name, nextValues);
                                        }}
                                        className="rounded border-gray-300 text-blue-600"
                                    />
                                    <span className="text-sm group-hover:text-blue-600 transition-colors">
                                        {opt.label}
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                );

            case "radio":
                return (
                    <div
                        className={`flex flex-wrap gap-3 rounded-md border p-1 ${errors[field.name] ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50/50"}`}
                    >
                        {field.options.map((opt) => (
                            <label
                                key={opt.value}
                                className="group flex cursor-pointer items-center gap-2 rounded px-1.5 py-1"
                            >
                                <input
                                    type="radio"
                                    name={field.name}
                                    required={field.required}
                                    checked={inputValues[field.name] === opt.value}
                                    onChange={() => handleChange(field.name, opt.value)}
                                    className="border-gray-300 text-blue-600"
                                />
                                <span className="text-sm group-hover:text-blue-600 transition-colors">
                                    {opt.label}
                                </span>
                            </label>
                        ))}
                    </div>
                );

            case "file": {
                const removeName = field.removeName;
                const isRemoved = removeName ? Boolean(inputValues[removeName]) : false;
                const selectedFile =
                    inputValues[field.name] instanceof File ? inputValues[field.name] : null;
                const previewUrl =
                    filePreviews[field.name] || (!isRemoved ? field.previewUrl : null);
                const hasImagePreview = Boolean(previewUrl);
                const selectedFileMessage =
                    field.selectedFileMessage ||
                    (hasImagePreview ? "New photo selected" : "File selected");

                return (
                    <div className="space-y-3">
                        {hasImagePreview && (
                            <div className="flex items-center gap-3 rounded border border-gray-200 bg-gray-50 p-3">
                                <img
                                    src={previewUrl}
                                    alt={field.previewAlt || field.label || "Preview"}
                                    className="h-16 w-16 rounded-full object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-gray-700">
                                        {selectedFile
                                            ? selectedFile.name
                                            : field.previewLabel || "Current photo"}
                                    </p>
                                    {selectedFile && (
                                        <p className="text-xs text-gray-500">
                                            {selectedFileMessage}
                                        </p>
                                    )}
                                </div>
                                {selectedFile ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                        onClick={() => clearSelectedFile(field)}
                                    >
                                        Remove
                                    </Button>
                                ) : (
                                    removeName && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                            onClick={() => handleChange(removeName, true)}
                                        >
                                            Delete Photo
                                        </Button>
                                    )
                                )}
                            </div>
                        )}

                        {selectedFile && !hasImagePreview && (
                            <div className="flex items-center justify-between gap-3 rounded border border-gray-200 bg-gray-50 p-3">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-gray-700">
                                        {selectedFile.name}
                                    </p>
                                    <p className="text-xs text-gray-500">{selectedFileMessage}</p>
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                    onClick={() => clearSelectedFile(field)}
                                >
                                    Remove
                                </Button>
                            </div>
                        )}

                        {removeName && isRemoved && !selectedFile && (
                            <div className="flex items-center justify-between rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                                <span>Photo will be deleted after saving.</span>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-8 border-red-200 text-red-600 hover:bg-white"
                                    onClick={() => handleChange(removeName, false)}
                                >
                                    Undo
                                </Button>
                            </div>
                        )}

                        <input
                            type="file"
                            name={field.name}
                            required={field.required}
                            accept={field.accept}
                            data-max-size={field.maxSize} // e.g. "2MB"
                            className="w-full border p-2 rounded"
                            onChange={(e) => handleFileChange(field, e.target.files[0])}
                        />
                    </div>
                );
            }
            default:
                return null;
        }
    };
    const checkDependField = (field) => {
        if (!field.onDepend) return true;

        const { dependField, value } = field.onDepend;
        const dependFieldName = inputValues[dependField];
        if (Array.isArray(dependFieldName)) {
            return Array.isArray(value)
                ? value.some((item) => dependFieldName.includes(item))
                : dependFieldName.includes(value);
        }

        return Array.isArray(value) ? value.includes(dependFieldName) : dependFieldName === value; //check depend input value is equal or not
    };

    const FieldSkeleton = () => (
        <div className="space-y-2 animate-pulse">
            <div className="h-5 w-24 bg-gray-200 rounded "></div> {/* Label Skeleton */}
            <div className="h-10 w-full bg-gray-100 rounded border mb-5"></div>{" "}
            {/* Input Skeleton */}
        </div>
    );

    const handleChange = (name, value) => {
        setModalFormContent((prev) => {
            const nextInputValues = { ...(prev.inputValues || {}), [name]: value };
            const derivedValues = typeof onValuesChange === "function"
                ? onValuesChange({ name, value, inputValues: nextInputValues }) || {}
                : {};

            return {
                ...prev,
                inputValues: { ...nextInputValues, ...derivedValues },
            };
        });

        //instant validate input
        validateField(name, value);
    };

    const handleDateRangeChange = (field, start, end) => {
        const endKey = field.endName || `${field.name}_end`;

        setModalFormContent((prev) => ({
            ...prev,
            inputValues: { ...prev.inputValues, [field.name]: start, [endKey]: end },
        }));

        validateField(field.name, start);
        validateField(endKey, end);
    };

    const handleLocationChange = (field, value, raw) => {
        const nextValues = {
            [field.name]: value,
        };

        if (field.locationNameField) {
            nextValues[field.locationNameField] = raw?.name || "";
        }

        setModalFormContent((prev) => ({
            ...prev,
            inputValues: { ...prev.inputValues, ...nextValues },
        }));

        validateField(field.name, value);
    };

    const handleFileChange = (field, file) => {
        setFilePreviews((prev) => {
            if (prev[field.name]) {
                URL.revokeObjectURL(prev[field.name]);
            }

            if (!file) {
                const { [field.name]: _, ...rest } = prev;
                return rest;
            }

            if (file.type?.startsWith("image/")) {
                return {
                    ...prev,
                    [field.name]: URL.createObjectURL(file),
                };
            }

            const { [field.name]: _, ...rest } = prev;
            return rest;
        });

        if (field.removeName) {
            setModalFormContent((prev) => ({
                ...prev,
                inputValues: {
                    ...prev.inputValues,
                    [field.name]: file,
                    [field.removeName]: false,
                },
            }));
            validateField(field.name, file);
            return;
        }

        handleChange(field.name, file);
    };

    const clearSelectedFile = (field) => {
        setFilePreviews((prev) => {
            if (prev[field.name]) {
                URL.revokeObjectURL(prev[field.name]);
            }

            const { [field.name]: _, ...rest } = prev;
            return rest;
        });

        const fileInput = formRef.current?.querySelector(`input[name="${field.name}"]`);
        if (fileInput) {
            fileInput.value = "";
        }

        setModalFormContent((prev) => ({
            ...prev,
            inputValues: {
                ...prev.inputValues,
                [field.name]: "",
                ...(field.removeName ? { [field.removeName]: false } : {}),
            },
        }));

        validateField(field.name, "");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Safety check
        if (!formRef.current) return;

        // Only validate when loading data
        if (isFetching) return;

        // Frontend validation check
        if (Object.keys(validateAllInputs()).length > 0) return;

        try {
            setModalFormContent((p) => ({ ...p, loading: true }));
            //Data submit to backend
            const response = await submitModalForm({
                mode,
                inputValues: normalizeFormValues(fields, inputValues),
            });
            console.log(response);
            if (response.status) {
                closeModal();
            }
        } catch (err) {
            // Backend validation mapping. A 422 doesn't always carry a field-level
            // `errors` map — ApiResponse::error() drops that key entirely when the
            // controller raises a plain business-rule message (e.g. "leave request
            // overlaps", "insufficient balance") without one. Falling back to {}
            // keeps the errors state a valid object instead of crashing the next render.
            if (err.response?.status === 422) {
                setErrors(err.response.data?.errors || {});
            }
        }
        setModalFormContent((p) => ({ ...p, loading: false }));
    };

    const closeModal = () => {
        setModalFormContent((p) => ({
            ...p,
            modalOpen: false,
            loading: false,
        }));
    };

    return (
        <Dialog open={modalOpen} onOpenChange={closeModal}>
            <DialogContent
                className={`max-h-[90vh] overflow-hidden flex flex-col ${maxWidth || ""}`}
                onPointerDownOutside={guardFreeDropDownOutside}
                onInteractOutside={guardFreeDropDownOutside}
            >
                <form
                    ref={formRef}
                    onSubmit={handleSubmit}
                    noValidate
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <DialogHeader className="shrink-0">
                        <DialogTitle>{title}</DialogTitle>
                        {description ? (
                            <p className="text-sm leading-5 text-slate-500">{description}</p>
                        ) : null}
                    </DialogHeader>

                    {/* Body */}
                    <div className="min-h-0 flex-1 overflow-y-auto p-4">
                        {beforeFields ? <div className="mb-4">{beforeFields}</div> : null}
                        <div className={formClassName || formGridClass(formColumns)}>
                            {isFetching ? (
                                // Render 3-5 skeleton fields while loading
                                [...Array(4)].map((_, i) => <FieldSkeleton key={i} />)
                            ) : fields.length > 0 ? (
                                fields.map((field) => {
                                    if (!checkDependField(field)) return null; //check this field depend on others field

                                    return (
                                        <div
                                            key={field.name}
                                            className={`space-y-1 ${fieldWrapperClassName(field, formColumns)}`}
                                        >
                                            <label className="text-sm">
                                                {field.label}
                                                {field.required && (
                                                    <span className="text-red-500">*</span>
                                                )}
                                            </label>

                                            {renderField(field)}

                                            {(field.helpText || field.note) &&
                                                !errors[field.name] && (
                                                    <p className="text-xs line-height:normal text-gray-500">
                                                        {field.helpText || field.note}
                                                    </p>
                                                )}

                                            {errors[field.name] && (
                                                <p className="text-xs text-red-500">
                                                    {errors[field.name]}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })
                            ) : (
                                <span className="text-red-600">Please set input fields.</span>
                            )}
                        </div>
                    </div>

                    {fields.length > 0 && (
                        <DialogFooter className="shrink-0 border-t pt-3">
                            <Button
                                onClick={closeModal}
                                type="button"
                                className="bg-background hover:bg-accent hover:text-accent-foreground text-gray-600 cursor-pointer"
                            >
                                Cancel {errors.length}
                            </Button>
                            <Button
                                disabled={loading}
                                type="submit"
                                className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                            >
                                {" "}
                                {loading ? (
                                    <>
                                        <Spinner /> Please wait...
                                    </>
                                ) : (
                                    buttonName
                                )}
                            </Button>
                        </DialogFooter>
                    )}
                </form>
                <IconManager
                    isOpen={Boolean(iconPickerField)}
                    selectedIconName={inputValues[iconPickerField] || "Heart"}
                    onClose={() => setIconPickerField(null)}
                    onSelect={(iconName) => {
                        if (iconPickerField) {
                            handleChange(iconPickerField, iconName);
                        }
                        setIconPickerField(null);
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

const NORMALIZE_MODES = new Set(["preserve", "trim-start", "trim", "lowercase-trim"]);

function resolveNormalizeMode(field) {
    if (NORMALIZE_MODES.has(field.normalize)) return field.normalize;
    if (field.type === "email") return "lowercase-trim";
    if (["text", "url"].includes(field.type)) return "trim";

    return "preserve";
}

function normalizeFieldValue(field, value, phase = "submit") {
    if (typeof value !== "string") return value;

    const mode = resolveNormalizeMode(field);
    if (mode === "preserve") return value;
    if (phase === "change") return value.replace(/^\s+/u, "");
    if (mode === "trim-start") return value.trimStart();
    if (mode === "lowercase-trim") return value.trim().toLowerCase();

    return value.trim();
}

function normalizeFormValues(fields, values) {
    return fields.reduce(
        (normalized, field) => {
            if (Object.hasOwn(normalized, field.name)) {
                normalized[field.name] = normalizeFieldValue(
                    field,
                    normalized[field.name],
                    "submit"
                );
            }

            return normalized;
        },
        { ...values }
    );
}

// FreeDropDown-based fields (date-range, etc.) portal their popover to
// document.body, outside this dialog's own DOM subtree. Without this, Radix
// treats any interaction inside that popover as "outside" and dismisses the
// whole dialog instead of letting the field handle its own click.
function guardFreeDropDownOutside(event) {
    if (event.target?.closest?.('[role="menu"]')) {
        event.preventDefault();
    }
}

function resolveTemporalConstraint(value, type) {
    if (value !== "now") {
        return value;
    }

    const now = new Date();
    now.setSeconds(0, 0);

    if (type === "date") {
        return getAdminDateInputValue(now);
    }

    if (type === "time") {
        return getDateTimeInputValue(now).slice(11, 16);
    }

    if (type === "datetime-local") {
        return getDateTimeInputValue(now);
    }

    return value;
}

function resolveLocationType(field) {
    if (field.locationType) {
        return field.locationType;
    }

    if (field.location_type) {
        return field.location_type;
    }

    return field.type?.replace("-select", "") || "country";
}

function formGridClass(columns = 1) {
    switch (Number(columns)) {
        case 2:
            return "grid gap-3 md:grid-cols-2";
        case 3:
            return "grid gap-3 md:grid-cols-2 xl:grid-cols-3";
        case 4:
            return "grid gap-3 md:grid-cols-2 xl:grid-cols-4";
        default:
            return "space-y-3";
    }
}

function fieldWrapperClassName(field, formColumns = 1) {
    return [fieldSpanClass(field, formColumns), field.wrapperClassName].filter(Boolean).join(" ");
}

function fieldSpanClass(field, formColumns = 1) {
    if (field.fullWidth || field.colSpan === "full") {
        return fullWidthSpanClass(formColumns);
    }

    const span = Number(field.colSpan || 1);
    const columns = Number(formColumns || 1);

    if (span <= 1 || columns <= 1) {
        return "";
    }

    if (columns === 2 && span >= 2) {
        return "md:col-span-2";
    }

    if (columns === 3) {
        if (span >= 3) return "md:col-span-2 xl:col-span-3";
        if (span === 2) return "md:col-span-2 xl:col-span-2";
    }

    if (columns === 4) {
        if (span >= 4) return "md:col-span-2 xl:col-span-4";
        if (span === 3) return "md:col-span-2 xl:col-span-3";
        if (span === 2) return "md:col-span-2 xl:col-span-2";
    }

    return "";
}

function fullWidthSpanClass(formColumns = 1) {
    switch (Number(formColumns)) {
        case 2:
            return "md:col-span-2";
        case 3:
            return "md:col-span-2 xl:col-span-3";
        case 4:
            return "md:col-span-2 xl:col-span-4";
        default:
            return "";
    }
}
