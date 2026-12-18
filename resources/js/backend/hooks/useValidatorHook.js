import { useCallback, useEffect, useState } from "react";

// Hook
export const useValidatorHook = (formRef, dependency) => {
    const [errors, setErrors] = useState({});

    // Manual instant Validate Field
    const validateField = useCallback(
        (name, value) => {
            const form = formRef.current;
            if (!form) return;

            const el = form.querySelector(`[name="${name}"]`);
            if (!el) return;

            // We pass 'value' directly so the validator doesn't rely on the old DOM value
            const fieldErrors = validateElement(el, form, value);
            if (fieldErrors.length > 0) {
                // Add or Update error
                setErrors((prev) => ({ ...prev, [name]: fieldErrors }));
            } else {
                // Remove error key entirely
                setErrors(({ [name]: _, ...rest }) => rest);
            }
        },
        [formRef]
    );

    useEffect(() => {
        const form = formRef.current;
        if (!form) return;
        const elements = form.querySelectorAll("input, select, textarea");

        const handleValidate = (e) => {
            const el = e.target;
            const name = el.name;
            if (!name) return;

            // Native fallback for blur/change
            const fieldErrors = validateElement(el, form);
            if (fieldErrors.length > 0) {
                // Add or Update error
                setErrors((prev) => ({ ...prev, [name]: fieldErrors }));
            } else {
                // Remove error key entirely
                setErrors(({ [name]: _, ...rest }) => rest);
            }
        };

        elements.forEach((el) => {
            el.addEventListener("blur", handleValidate);
            el.addEventListener("change", handleValidate);
            //el.addEventListener("input", handleValidate);
            // if validateField() use then REMOVED "input" listener to prevent conflict with React state updates
        });

        return () => {
            elements.forEach((el) => {
                el.removeEventListener("blur", handleValidate);
                el.removeEventListener("change", handleValidate);
                //el.removeEventListener("input", handleValidate);
            });
        };
    }, [formRef, dependency]);

    const validateAllInputs = useCallback(
        ({ focusFirstInvalid = true } = {}) => {
            const form = formRef.current;
            if (!form) return {};

            const allErrors = {};
            let firstInvalidElement = null;
            const elements = form.querySelectorAll("input, select, textarea");

            elements.forEach((el) => {
                const errs = validateElement(el, form);
                el.removeAttribute("aria-invalid");

                if (errs.length) {
                    allErrors[el.name] = errs;
                    el.setAttribute("aria-invalid", "true");
                    firstInvalidElement ??= el;
                }
            });

            setErrors(allErrors);
            if (focusFirstInvalid && firstInvalidElement) {
                focusInvalidElement(firstInvalidElement);
            }

            return allErrors;
        },
        [formRef]
    );

    const clearErrors = useCallback((names) => {
        if (!names) {
            setErrors({});
            return;
        }

        const namesToClear = new Set(Array.isArray(names) ? names : [names]);
        setErrors((current) =>
            Object.fromEntries(Object.entries(current).filter(([name]) => !namesToClear.has(name)))
        );
    }, []);

    return { errors, validateAllInputs, setErrors, validateField, clearErrors };
};
// Validate single input
const validateElement = (el, form, manualValue) => {
    const name = el.name;
    if (!name || el.disabled) return [];

    const type = el.type;
    const rawValue = manualValue !== undefined ? String(manualValue) : String(el.value ?? "");
    const value = type === "password" ? rawValue : rawValue.trim();
    const isRequired = el.required;
    const customError = el.dataset.error;
    const fieldLabel = el.dataset.label || prettyName(name);
    const errors = [];

    const addError = (msg) => errors.push(msg);

    if (type === "password" && rawValue !== rawValue.trim()) {
        addError(`${fieldLabel} cannot start or end with a space`);
    }

    //  Required validation
    if (isRequired) {
        if (
            (type === "checkbox" && !form.querySelector(`input[name="${name}"]:checked`)) ||
            (type === "radio" && !form.querySelector(`input[name="${name}"]:checked`)) ||
            (type === "file" && el.files.length === 0) ||
            (type === "select-multiple" && el.selectedOptions.length === 0) ||
            (type === "select-one" && !el.value) ||
            (type !== "checkbox" &&
                type !== "radio" &&
                type !== "file" &&
                type !== "select-one" &&
                type !== "select-multiple" &&
                value === "")
        ) {
            addError(customError || `${fieldLabel} is required`);
            return errors;
        }
    }

    // Type validations
    if (value) {
        if (type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
            addError(customError || "Invalid email address");

        if (type === "url") {
            try {
                new URL(value);
            } catch {
                addError(customError || "Invalid URL");
            }
        }

        if (type === "number" && isNaN(value))
            addError(customError || `${fieldLabel} must be a number`);

        if (type === "date" && isNaN(Date.parse(value))) addError(customError || "Invalid date");

        // Length checks (ignore -1 or invalid)
        const minLength = parseInt(el.minLength);
        const maxLength = parseInt(el.maxLength);
        if (!isNaN(minLength) && minLength > 0 && value.length < minLength)
            addError(`${fieldLabel} must be at least ${minLength} characters`);

        if (!isNaN(maxLength) && maxLength > 0 && value.length > maxLength)
            addError(`${fieldLabel} must not exceed ${maxLength} characters`);

        //  Number range
        if (el.min && parseFloat(value) < parseFloat(el.min))
            addError(`${fieldLabel} must be greater than or equal to ${el.min}`);

        if (el.max && parseFloat(value) > parseFloat(el.max))
            addError(`${fieldLabel} must be less than or equal to ${el.max}`);

        //  Pattern
        if (el.pattern && !new RegExp(el.pattern).test(value))
            addError(`${fieldLabel} format is invalid`);
    }

    // File validation
    if (type === "file" && el.files.length > 0) {
        const accept = el.getAttribute("accept");
        const maxSizeAttr = el.getAttribute("data-max-size");
        const maxSize = parseMaxSize(maxSizeAttr);

        Array.from(el.files).forEach((file) => {
            const fileType = file.type.toLowerCase();
            const fileExt = "." + file.name.split(".").pop().toLowerCase();

            // File type check
            if (accept) {
                const allowed = accept.split(",").map((t) => t.trim().toLowerCase());
                const isAllowed = allowed.some((t) => fileType.includes(t) || fileExt === t);
                if (!isAllowed) addError(`Invalid file type for ${fieldLabel} (${file.name})`);
            }

            // File size check (only if provided)
            if (maxSize && file.size > maxSize)
                addError(`${fieldLabel} (${file.name}) exceeds max size of ${maxSizeAttr}`);
        });
    }

    return errors;
};

const focusInvalidElement = (invalidElement) => {
    const schedule = globalThis.requestAnimationFrame || ((callback) => setTimeout(callback, 0));

    schedule(() => {
        const focusTarget =
            (invalidElement.type === "hidden" &&
                invalidElement.parentElement?.querySelector(
                    'button:not([disabled]), [role="combobox"], input:not([type="hidden"]), select, textarea'
                )) ||
            invalidElement;

        focusTarget.scrollIntoView?.({ behavior: "smooth", block: "center", inline: "nearest" });
        focusTarget.focus?.({ preventScroll: true });
    });
};

// Helper: make field names readable
const prettyName = (name) =>
    name.replace(/[_-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

// Helper: parse data-max-size like "2MB", "500KB", etc.
const parseMaxSize = (sizeStr) => {
    if (!sizeStr) return null;
    const units = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
    const match = sizeStr.toUpperCase().match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)$/);
    if (!match) return null;
    return parseFloat(match[1]) * units[match[2]];
};
