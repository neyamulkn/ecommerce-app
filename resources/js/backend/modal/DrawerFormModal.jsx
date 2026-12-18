import { useState, useEffect } from "react";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@backend/components/ui/sheet";
export function DrawerFormModal({openModal,title,fields,onSubmit,onClose,buttonName = "Save", maxWidth = "max-w-md"}) {
    //  Modal data state is defined HERE
    const [formInputData, setFormInputData] = useState({});
    const [errors, setErrors] = useState({});

    // Optional: reset modal Data when modal opens
    useEffect(() => {
        setErrors({});
        const initial = {};
        fields.forEach(f => {
            initial[f.name] =
            f.default ??
            (f.type === "checkbox" ? false : "");
        });
        setFormInputData(initial);
    }, [openModal, fields]);

    const renderField = field => {
        const commonProps = {
            name: field.name,
            required: field.required,
            min: field.min,
            max: field.max,
            minLength: field.minLength,
            maxLength: field.maxLength,
            className: "common-input-text w-full text-sm border rounded-md",
        };

        switch (field.type) {
            case "text":
            case "url":
            case "number":
            return (
                <input
                type={field.type}
                {...commonProps}
                value={formInputData[field.name] || ""}
                onChange={e =>
                    handleChange(field.name, e.target.value)
                }
                />
            );

            case "textarea":
            return (
                <textarea
                {...commonProps}
                value={formInputData[field.name] || ""}
                onChange={e =>
                    handleChange(field.name, e.target.value)
                }
                />
            );

            case "select":
            return (
                <select
                {...commonProps}
                value={formInputData[field.name]}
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
                onChange={e =>
                    handleChange(field.name, e.target.files[0])
                }
                />
            );

            default:
            return null;
        }
    };

    const validate = () => {
        const newErrors = {};

        fields.forEach(field => {
            const value = formInputData[field.name];

            if (field.required && !value) {
            newErrors[field.name] = "This field is required";
            }

            if (
            field.minLength &&
            value?.length < field.minLength
            ) {
            newErrors[field.name] =
                `Minimum ${field.minLength} characters`;
            }

            if (
            field.maxLength &&
            value?.length > field.maxLength
            ) {
            newErrors[field.name] =
                `Maximum ${field.maxLength} characters`;
            }
        });

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const checkDependField = (field) => {
        if (!field.onDepend) return true;
        const { dependField, value } = field.onDepend;
        const dependFieldName = formInputData[dependField];
        return Array.isArray(value) ? value.includes(dependFieldName) : dependFieldName === value; //check depend input value is equal or not
    };

    const handleChange = (name, value) => {
        setFormInputData(prev => ({
            ...prev,
            [name]: value,
        }));
    };

    const submit = () => {
        if (!validate()) return;
        onSubmit(formInputData);   // THIS is where data goes out
        onClose();
    };

    return (
        <Sheet open={openModal} onOpenChange={onClose}>
        <SheetContent
            side="right"
            className="w-[400px] max-w-full flex flex-col"
        >
        <SheetHeader>
        <SheetTitle>{title}</SheetTitle>
        </SheetHeader>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-4">
            {fields.map(field => {
            if (!checkDependField(field)) return null;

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
                    {errors[field.name]}
                    </p>
                )}
                </div>
            );
            })}
        </div>
        </div>

        {/* Footer */}
        <SheetFooter className="border-t p-4">
        <button onClick={onClose}>Cancel</button>
        <button onClick={submit}>{buttonName}</button>
        </SheetFooter>
    </SheetContent>
    </Sheet>
    );
}
