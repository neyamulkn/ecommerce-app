export const validateForm = (formElement) => {
    const errors = {};
    const elements = formElement.querySelectorAll("input, select, textarea");

    elements.forEach((el) => {
        const name = el.name;
        const value = el.type === "checkbox" ? el.checked : el.type === "file" ? el.files : el.value?.trim();
        const type = el.type;
        const isRequired = el.required;
        const customError = el.dataset.error;

        if (!name) return;

        const addError = (message) => {
            if (!errors[name]) errors[name] = [];
            errors[name].push(message);
        };

        //const label = el.getAttribute("data-label") || name;

        // === Required Validation ===
        if (isRequired) {
            if (
                (type === "checkbox" && !formElement.querySelector(`input[name="${name}"]:checked`)) ||
                (type === "radio" &&
                !formElement.querySelector(`input[name="${name}"]:checked`)) ||
                (type === "file" && el.files.length === 0) ||
                (type !== "checkbox" && type !== "radio" && value === "") )
            {
                addError(customError || `${prettyName(name)} is required`);
                return;
            }
        }

        // === Type-Based Validation ===
        if (value) {
            if (type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                addError(customError || "Invalid email address");
            }

            if (type === "number" && isNaN(value)) {
                addError(customError || "Must be a number");
            }

            if (type === "date" && isNaN(Date.parse(value))) {
                addError(customError || "Invalid date format");
            }

            // === Min / Max Validation ===
            if (el.hasAttribute("minlength") && value.length < parseInt(el.minLength)) {
                addError(
                customError ||
                    `${prettyName(name)} must be at least ${el.minLength} characters`
                );
            }

            if (el.hasAttribute("maxlength") && value.length > parseInt(el.maxLength)) {
                addError(
                customError ||
                    `${prettyName(name)} must not exceed ${el.maxLength} characters`
                );
            }

            if (el.hasAttribute("min") && parseFloat(value) < parseFloat(el.min)) {
                addError(
                customError ||
                    `${prettyName(name)} must be greater than or equal to ${el.min}`
                );
            }

            if (el.hasAttribute("max") && parseFloat(value) > parseFloat(el.max)) {
                addError(
                customError ||
                    `${prettyName(name)} must be less than or equal to ${el.max}`
                );
            }

            if (el.hasAttribute("pattern")) {
                const regex = new RegExp(el.pattern);
                if (!regex.test(value)) {
                addError(customError || `${prettyName(name)} format is invalid`);
                }
            }

            if (el.type === "file" && el.files.length > 0) {
                const accept = el.getAttribute("accept");
                const maxSizeAttr = el.getAttribute("data-max-size"); // e.g. "2MB"
                const maxSize = parseMaxSize(maxSizeAttr); // converts to bytes

                for (const file of el.files) {
                    const fileType = file.type.toLowerCase(); // e.g. "image/png"
                    const fileExt = "." + file.name.split(".").pop().toLowerCase(); // e.g. ".png"

                    // --- Type Check ---
                    if (accept) {
                        const allowed = accept.split(",").map((t) => t.trim().toLowerCase());
                        const isAllowed = allowed.some((t) => fileType === t || fileExt === t);
                        if (!isAllowed) {
                            addError(`Invalid file type for ${prettyName(name)} (${file.name})`);
                            break; // stop checking further
                        }
                    }

                    console.log(file.size, maxSizeAttr);

                    // --- Size Check ---
                    if (maxSize && file.size > maxSize) {
                    addError(
                        `${prettyName(name)} exceeds max size of ${maxSizeAttr}`
                    );
                    }
                }
            }
        }
    });

    return errors;
};

// Helper function to prettify names like "user_email" -> "User email"
function prettyName(name) {
    return name.replace(/[_-]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
}

// --- Helper function: convert "2MB" / "500KB" / "1GB" to bytes ---
function parseMaxSize(sizeStr) {
    if (!sizeStr) return null;
    const units = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
    const match = sizeStr.toUpperCase().match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)$/);
    if (!match) return null;
    return parseFloat(match[1]) * units[match[2]];
}
