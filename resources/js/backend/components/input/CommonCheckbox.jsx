import { CircleHelp } from "lucide-react";
import { useId } from "react";

const sizeConfig = {
    small: {
        checkbox: "w-3 h-3",
        customCheckbox: "max-h-[12px] min-h-[12px] max-w-[12px] min-w-[12px]",
        checkmark: "h-[1.5px] w-[6px]",
        label: "text-fs12 leading-3",
        gap: "gap-x-1",
    },
    medium: {
        checkbox: "w-4 h-4",
        customCheckbox: "max-h-[16px] min-h-[16px] max-w-[16px] min-w-[16px]",
        checkmark: "h-[2px] w-[8px]",
        label: "text-fs14 leading-4",
        gap: "gap-x-s5",
    },
    large: {
        checkbox: "w-[18px] h-[18px]",
        customCheckbox: "max-h-[18px] min-h-[18px] max-w-[18px] min-w-[18px]",
        checkmark: "h-[2.5px] w-[10px]",
        label: "text-fs15 leading-5",
        gap: "gap-x-2",
    },
};

const CommonCheckbox = ({
    label = "",
    checked = false,
    defaultChecked = false,
    onChange,
    showInterrogationMark = false,
    onClick,
    disabled = false,
    size = "medium",
}) => {
    const config = sizeConfig[size];
    const checkboxId = useId();

    // Prevent interaction when disabled
    const handleChange = (e) => {
        if (disabled) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        onChange?.(e);
    };

    const handleClick = (e) => {
        e.stopPropagation();
        if (disabled) {
            e.preventDefault();
            return;
        }
        onClick?.(e);
    };

    return (
        <div className={`flex items-center ${config.gap}`}>
            {defaultChecked ? (
                /* Custom UI for specific "checked" state if defaultChecked is used */
                <div
                    className={`${config.customCheckbox} rounded-[3px] flex justify-center items-center bg-cRoyalBlue transition-all duration-200 ${
                        disabled
                            ? "opacity-50 cursor-not-allowed"
                            : "cursor-pointer hover:opacity-90"
                    }`}
                    onClick={handleClick}
                >
                    <div className={`bg-white ${config.checkmark}`}></div>
                </div>
            ) : (
                /* Standard HTML Checkbox */
                <input
                    id={checkboxId}
                    onClick={handleClick}
                    type="checkbox"
                    disabled={disabled}
                    className={`${config.checkbox} rounded-br4 accent-cRoyalBlue checked:bg-cRoyalBlue checked:border-cRoyalBlue focus:ring-cRoyalBlue checked:text-white transition-all duration-200 ${
                        disabled
                            ? "opacity-50 cursor-not-allowed"
                            : "cursor-pointer hover:opacity-90"
                    }`}
                    checked={checked}
                    onChange={handleChange}
                />
            )}

            {label && (
                <div className="flex gap-x-2 items-center">
                    <label
                        htmlFor={checkboxId}
                        className={`font-medium dark:text-white text-cGray400 transition-colors duration-200 ${
                            config.label
                        } ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
                    >
                        {label}
                    </label>
                    {showInterrogationMark && <CircleHelp size={14} className="text-cGray400" />}
                </div>
            )}
        </div>
    );
};

export default CommonCheckbox;
