import { AlertTriangle, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import StaffSelect from "@backend/components/input/StaffSelect";
import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";

const inputClass =
    "mt-1 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function initialValues(fields = []) {
    return fields.reduce(
        (values, field) => ({
            ...values,
            [field.name]: field.defaultValue ?? (field.type === "checkbox" ? false : ""),
        }),
        {}
    );
}

function ActionField({ field, value, values, selectionContext, onChange, error }) {
    const commonProps = {
        id: `bulk-field-${field.name}`,
        name: field.name,
        disabled: field.disabled,
    };
    const helpText =
        typeof field.helpText === "function"
            ? field.helpText(values, selectionContext)
            : field.helpText;

    return (
        <div>
            {field.type === "checkbox" ? (
                <label className="flex items-start gap-2 text-sm text-slate-700">
                    <Checkbox
                        {...commonProps}
                        checked={Boolean(value)}
                        onCheckedChange={(checked) => onChange(checked === true)}
                    />
                    <span>{field.label}</span>
                </label>
            ) : field.type === "staff-select" ? (
                <div>
                    <label
                        htmlFor={commonProps.id}
                        className="mb-1 block text-sm font-medium text-slate-700"
                    >
                        {field.label}
                        {field.required ? <span className="ml-0.5 text-red-500">*</span> : null}
                    </label>
                    <input {...commonProps} type="hidden" value={value ?? ""} readOnly />
                    <StaffSelect
                        value={value ?? ""}
                        initialOptions={field.options || []}
                        endpoint={null}
                        remoteSearch={false}
                        disabled={field.disabled}
                        placeholder={field.placeholder || "Search and select staff"}
                        triggerClassName={error ? "border-red-500 bg-red-50" : "border-slate-200"}
                        onChange={onChange}
                    />
                </div>
            ) : (
                <label
                    htmlFor={commonProps.id}
                    className="block text-sm font-medium text-slate-700"
                >
                    {field.label}
                    {field.required ? <span className="ml-0.5 text-red-500">*</span> : null}
                    {field.type === "select" ? (
                        <select
                            {...commonProps}
                            value={value ?? ""}
                            onChange={(event) => onChange(event.target.value)}
                            className={inputClass}
                        >
                            <option value="">{field.placeholder || "Select an option"}</option>
                            {(field.options || []).map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    ) : field.type === "textarea" ? (
                        <textarea
                            {...commonProps}
                            value={value ?? ""}
                            rows={field.rows || 3}
                            placeholder={field.placeholder}
                            onChange={(event) => onChange(event.target.value)}
                            className={`${inputClass} h-auto py-2`}
                        />
                    ) : (
                        <input
                            {...commonProps}
                            type={field.type || "text"}
                            value={value ?? ""}
                            placeholder={field.placeholder}
                            onChange={(event) => onChange(event.target.value)}
                            className={inputClass}
                        />
                    )}
                </label>
            )}
            {helpText ? <p className="mt-1 text-xs text-slate-500">{helpText}</p> : null}
            {error ? <p className="mt-1 text-xs font-medium text-red-600">{error}</p> : null}
        </div>
    );
}

export default function BulkActionDialog({
    action,
    selectedIds,
    open,
    onOpenChange,
    onCompleted,
    selectionContext = {},
}) {
    const fields = useMemo(() => action?.fields || [], [action]);
    const [values, setValues] = useState({});
    const [errors, setErrors] = useState({});
    const [submitError, setSubmitError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const visibleFields = useMemo(
        () =>
            fields.filter((field) =>
                typeof field.visible === "function"
                    ? field.visible(values, selectionContext)
                    : field.visible !== false
            ),
        [fields, selectionContext, values]
    );

    useEffect(() => {
        setValues(initialValues(fields));
        setErrors({});
        setSubmitError("");
    }, [action, fields, open]);

    if (!action) return null;

    const selectedCount = selectedIds.length;
    const description =
        typeof action.confirm === "function"
            ? action.confirm(selectedCount, { selectedIds, selectedCount, ...selectionContext })
            : action.confirm || `Apply this action to ${selectedCount} selected records?`;

    const submit = async (event) => {
        event.preventDefault();
        const nextErrors = visibleFields.reduce((result, field) => {
            if (
                field.required &&
                (values[field.name] === "" ||
                    values[field.name] === null ||
                    values[field.name] === undefined)
            ) {
                result[field.name] = `${field.label} is required.`;
            }
            return result;
        }, {});

        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) return;

        setSubmitError("");
        setSubmitting(true);
        try {
            await action.handler({ selectedIds, values, action });
            onOpenChange(false);
            onCompleted?.(action);
        } catch (error) {
            setSubmitError(
                error?.response?.data?.message ||
                    error?.message ||
                    "The action could not be completed."
            );
        } finally {
            setSubmitting(false);
        }
    };

    const CustomComponent = action.component;
    const ActionIcon = action.icon;

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => !submitting && onOpenChange(nextOpen)}>
            <DialogContent className={action.dialogClassName || "sm:max-w-md"}>
                {CustomComponent ? (
                    <CustomComponent
                        action={action}
                        selectedIds={selectedIds}
                        selectionContext={selectionContext}
                        onCancel={() => onOpenChange(false)}
                        onCompleted={() => {
                            onOpenChange(false);
                            onCompleted?.(action);
                        }}
                    />
                ) : (
                    <form onSubmit={submit} className="space-y-5">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                {action.variant === "danger" ? (
                                    <AlertTriangle className="size-5 text-red-600" />
                                ) : null}
                                {action.dialogTitle || action.label}
                            </DialogTitle>
                            <DialogDescription>{description}</DialogDescription>
                        </DialogHeader>

                        {visibleFields.length ? (
                            <div className="space-y-4">
                                {visibleFields.map((field) => (
                                    <ActionField
                                        key={field.name}
                                        field={field}
                                        value={values[field.name]}
                                        values={values}
                                        selectionContext={selectionContext}
                                        error={errors[field.name]}
                                        onChange={(value) => {
                                            setValues((current) => ({
                                                ...current,
                                                [field.name]: value,
                                            }));
                                            setErrors((current) => ({
                                                ...current,
                                                [field.name]: undefined,
                                            }));
                                        }}
                                    />
                                ))}
                            </div>
                        ) : null}

                        {submitError ? (
                            <p
                                role="alert"
                                className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
                            >
                                {submitError}
                            </p>
                        ) : null}

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={submitting}
                                onClick={() => onOpenChange(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant={action.variant === "danger" ? "destructive" : "default"}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <Loader2 className="animate-spin" />
                                ) : ActionIcon ? (
                                    <ActionIcon />
                                ) : null}
                                {submitting ? "Processing..." : action.confirmLabel || action.label}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
