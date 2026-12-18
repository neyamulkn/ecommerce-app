import React, {useEffect , useRef, useState } from "react";


import { Button } from "@backend/components/ui/button";
import { Spinner } from "@backend/components/ui/spinner";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
export function DynamicForm({formContent, onSubmit, isFetching = false}) {
    const {title, fields = [], initialData=null, buttonName='Submit', loading, maxWidth} = formContent;
    const [formInputData, setFormInputData] = useState({});
    const formRef = useRef();
    const { errors, setErrors, validateAllInputs} = useValidatorHook(formRef);
    // reset modal Data when modal opens
    useEffect(() => {
        const initial = {};
        fields.forEach(f => {
            initial[f.name] =
            initialData?.[f.name] ??
            f.default ??
            (f.type === "checkbox" ? false : "");
        });
        setFormInputData(initial);
    }, []);

    const renderField = field => {
        const commonProps = {
        name: field.name,
        required: field.required,
        min: field.min,
        max: field.max,
        minLength: field.minLength,
        maxLength: field.maxLength,
        pattern: field.pattern,
        placeholder: field.placeholder,
        className:`w-full border p-2 rounded ${errors[field.name] ? 'border-red-500' : 'border-gray-300'}`
        };

        switch (field.type) {
            case "text":
            case "url":
            case "number":
            return (
                <input
                type={field.type}
                {...commonProps}
                defaultValue={formInputData[field.name] || ""}
                onChange={e =>
                    handleChange(field.name, e.target.value)
                }

                />
            );

            case "textarea":
            return (
                <textarea
                {...commonProps}

                onChange={e =>
                    handleChange(field.name, e.target.value)
                }
                />
            );

            case "select":
            return (
                <select
                {...commonProps}

                onChange={e =>
                    handleChange(field.name, e.target.value)
                }
                >
                {field.options.map(opt => (
                    <option
                    key={opt.value}
                    value={opt.value}
                    >
                    {opt.label}
                    </option>
                ))}
                </select>
            );

            case "checkbox":
            return (
                <input
                type="checkbox"
                checked={!!formInputData[field.name]}
                onChange={e =>
                    handleChange(field.name, e.target.checked)
                }
                />
            );

            case "radio":
            return (
                <div className="flex gap-4">
                {field.options.map(opt => (
                    <label key={opt} className="flex gap-1">
                    <input
                        type="radio"
                        name={field.name}
                        checked={formInputData[field.name] === opt}
                        onChange={() =>
                        handleChange(field.name, opt)
                        }
                    />
                    {opt}
                    </label>
                ))}
                </div>
            );

            case "file":
            return (
                <input
                type="file"
                name={field.name}
                required={field.required}
                accept={field.accept}
                data-max-size={field.maxSize} // e.g. "2MB"
                onChange={e =>
                    handleChange(field.name, e.target.files[0])
                }
                />
            );

            default:
            return null;
        }
    };
    const checkDependField = (field) => {
        if (!field.onDepend) return true;

        const { dependField, value } = field.onDepend;
        const dependFieldName = formInputData[dependField];
        return Array.isArray(value) ? value.includes(dependFieldName) : dependFieldName === value; //check depend input value is equal or not
    };

    const FieldSkeleton = () => (
        <div className="space-y-2 animate-pulse">
            <div className="h-5 w-24 bg-gray-200 rounded "></div> {/* Label Skeleton */}
            <div className="h-10 w-full bg-gray-100 rounded border mb-5"></div> {/* Input Skeleton */}
        </div>
    );

    const handleChange = (name, value) => {
        setFormInputData(prev => ({
            ...prev,
            [name]: value,
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        // Frontend validation check
        if (Object.keys(validateAllInputs()).length > 0) return;

        try {
            //Data submit to backend
            const response = await onSubmit(formInputData);
            console.log(response);
        } catch (err) {
            console.log(err.response);
            // Backend validation mapping. ApiResponse::error() omits the `errors`
            // key entirely for a plain business-rule message, so fall back to {}
            // instead of setting the errors state to undefined.
            if (err.response?.status === 422) {
            setErrors(err.response.data?.errors || {});
            }
        }
    };
    return (
    <form ref={formRef}  onSubmit={handleSubmit} noValidate className={`max-h-[90vh] flex flex-col ${maxWidth}`}>
        <h1>{title}</h1>
        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
            <div className="space-y-3">
            {isFetching ? (
                // Render 3-5 skeleton fields while loading
                [...Array(4)].map((_, i) => <FieldSkeleton key={i} />)
            ) :fields.length > 0 ?  fields.map(field => {
                if (!checkDependField(field)) return null; //check this field depend on others field

                return (
                <div key={field.name} className="space-y-1">
                    <label className="text-sm font-medium">
                    {field.label}
                    {field.required && (
                        <span className="text-red-500">*</span>
                    )}
                    </label>

                    {renderField(field)}

                    {errors[field.name] && (
                        <p className="text-xs text-red-500">
                            {Array.isArray(errors[field.name])
                            ? errors[field.name][0]
                            : errors[field.name]}
                        </p>
                    )}
                </div>
                )
            }) : <span className="text-red-600">Please set input field.</span>}
        </div>
        </div>

        {fields.length > 0 &&
        <div className="border-t pt-3 flex gap-2 justify-end">
            <Button type="reset" className="bg-red-600 hover:bg-red-700 text-white cursor-pointer">
            Cancel</Button>
            <Button disabled={loading} type="submit" className="bg-green-600 hover:bg-green-700 text-white cursor-pointer"> {loading ? <><Spinner /> Please wait...</>  : buttonName}</Button>
        </div> }
    </form>
    );
}
