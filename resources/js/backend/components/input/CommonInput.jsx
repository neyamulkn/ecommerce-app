"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { forwardRef, useState } from "react";

import InfoIcon from "@/backend/assets/svgIcon/InfoIcon";

import InputLabel from "./InputLabel";

const CommonInput = forwardRef(
    (
        {
            label,
            type = "text",
            name = "name",
            placeholder = "",
            tooltipText = "",
            rightIcon,
            rightIconOnClick,
            value,
            onChange,
            register,
            validationRules = {},
            showPrefix = false,
            showSuffix = false,
            textarea = false,
            rows = 3,
            error = false,
            autoComplete = "off",
            required = false,
            disabled = false,
            max,
            min,
            step,
            inputBorder = "common-input-border",
            showPercentage = false,
            errorMessage = "",
            errorMessageClassName = "text-[#DA3E33] text-sm",
            leftIcon,
            className,
            onKeyDown,
            onFocus,
            onBlur,
            autoFocus,
            inputMode = "text",
            pattern,
            onPaste,
        },
        ref
    ) => {
        const commonClass = `${error ? "require-filed-border" : inputBorder}`;
        const [isPasswordVisible, setIsPasswordVisible] = useState(false);

        const togglePasswordVisibility = () => {
            setIsPasswordVisible(!isPasswordVisible);
        };

        // Prevents 'e', '+', '-' in number inputs
        const handleKeyDown = (e) => {
            if (type === "number") {
                if (["e", "E", "-", "+"].includes(e.key)) {
                    e.preventDefault();
                }
            }
            onKeyDown?.(e);
        };

        const handlePaste = (e) => {
            if (type === "number") {
                const pastedText = e.clipboardData.getData("text");
                if (/[eE\-+]/.test(pastedText)) {
                    e.preventDefault();
                }
            }
            onPaste?.(e);
        };

        return (
            <div className="w-full">
                <InputLabel label={label} required={required} tooltipText={tooltipText} />

                {!textarea ? (
                    <div className="flex gap-x-2">
                        {showPrefix && (
                            <div
                                className={`${commonClass} px-2 md:px-3 common-input-height flex justify-center items-center bg-white text-cGray600`}
                            >
                                https://
                            </div>
                        )}
                        <div className="relative w-full h-fit">
                            {showPercentage && (
                                <div className="absolute flex items-center h-full common-input-text-without-color text-cGray400 left-3">
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        width="12"
                                        height="12"
                                        viewBox="0 0 14 15"
                                        fill="none"
                                    >
                                        <path
                                            d="M3.07718 6.07195C3.18848 6.08586 3.29515 6.0905 3.40646 6.0905C4.09286 6.0905 4.75144 5.85861 5.28943 5.42265C5.91554 4.91712 6.30976 4.19826 6.39788 3.39591C6.486 2.59356 6.2541 1.80976 5.74858 1.18365C4.70506 -0.110311 2.80354 -0.314377 1.50958 0.72914C0.88347 1.23467 0.489253 1.95353 0.401134 2.75588C0.313015 3.55823 0.544907 4.34203 1.05043 4.96814C1.5606 5.59425 2.27946 5.98847 3.07718 6.07195ZM1.78785 2.90429C1.83423 2.47297 2.04757 2.08803 2.3815 1.8144C2.67368 1.57787 3.02616 1.45728 3.39719 1.45728C3.45748 1.45728 3.51313 1.46192 3.57343 1.46656C4.00475 1.51294 4.38969 1.72628 4.66332 2.06484C4.93695 2.40341 5.05754 2.82545 5.01116 3.25677C4.96478 3.68809 4.75144 4.07303 4.41751 4.34667C4.08359 4.6203 3.65691 4.74088 3.22559 4.69451C2.79427 4.64813 2.40932 4.43479 2.13569 4.09622C1.8667 3.75766 1.74147 3.33561 1.78785 2.90429Z"
                                            fill={"#9CA3AF"}
                                        />
                                        <path
                                            d="M12.44 9.49615C11.3965 8.20219 9.49495 7.99812 8.20099 9.04164C7.57488 9.54717 7.18066 10.266 7.09254 11.0684C7.00442 11.8707 7.23631 12.6545 7.74184 13.2806C8.24737 13.9068 8.96623 14.301 9.76858 14.3891C9.87989 14.403 9.98656 14.4076 10.0979 14.4076C10.7843 14.4076 11.4428 14.1757 11.9808 13.7398C13.2748 12.6916 13.4835 10.7901 12.44 9.49615ZM11.1089 12.6499C10.7704 12.9235 10.3483 13.0441 9.91699 12.9977C9.48567 12.9514 9.10073 12.738 8.8271 12.3994C8.55346 12.0609 8.43288 11.6388 8.47926 11.2075C8.52564 10.7762 8.73898 10.3913 9.0729 10.1176C9.37436 9.87645 9.73148 9.76051 10.0886 9.76051C10.5617 9.76051 11.0347 9.96921 11.3547 10.3634C11.9159 11.0637 11.8046 12.0887 11.1089 12.6499Z"
                                            fill={"#9CA3AF"}
                                        />
                                        <path
                                            d="M12.922 1.95617C12.6808 1.65471 12.2448 1.60833 11.9434 1.8495L0.385857 11.1623C0.0843962 11.4035 0.0380179 11.8394 0.279186 12.1409C0.418322 12.3125 0.61775 12.4006 0.821815 12.4006C0.974864 12.4006 1.12791 12.3496 1.25777 12.2476L12.8153 2.93939C13.1168 2.69359 13.1631 2.25763 12.922 1.95617Z"
                                            fill={"#9CA3AF"}
                                        />
                                    </svg>
                                </div>
                            )}
                            <input
                                disabled={disabled}
                                required={required}
                                inputMode={inputMode}
                                pattern={pattern}
                                onPaste={handlePaste}
                                autoFocus={autoFocus}
                                ref={ref}
                                name={name}
                                className={`common-input-text common-input-height ${className} ${commonClass} ${
                                    showSuffix
                                        ? "py-2.5 pl-2 md:pl-3 pr-25"
                                        : `${
                                              showPercentage || leftIcon
                                                  ? "pl-9 md:pr-3 pr-2"
                                                  : "md:px-3 px-2"
                                          }`
                                } w-full outline-none focus:outline-none ${
                                    disabled ? "cursor-not-allowed bg-cGray50" : ""
                                }`}
                                type={
                                    type === "password"
                                        ? !isPasswordVisible
                                            ? "password"
                                            : "text"
                                        : type
                                }
                                min={type === "number" ? (min ?? 0) : undefined}
                                step={type === "number" ? step : undefined}
                                max={type === "number" ? max : undefined}
                                maxLength={type === "number" ? undefined : (max ?? 255)}
                                minLength={type === "number" ? undefined : (min ?? 0)}
                                placeholder={placeholder}
                                value={value ?? ""}
                                onFocus={onFocus}
                                onKeyDown={handleKeyDown}
                                onBlur={onBlur}
                                onChange={(e) => {
                                    const { value } = e.target;
                                    if (value.startsWith(" ")) return;
                                    if (type === "number" && parseFloat(value) < 0) return;
                                    onChange?.(e);
                                }}
                                autoComplete={autoComplete}
                                {...(register && register(name, validationRules))}
                            />

                            {showSuffix && (
                                <div className="md:px-3 px-1 h-[90%] bg-[#E0F0FF] font-medium flex justify-center items-center text-[10px] md:text-sm leading-5.25 text-cPrimary600 rounded-md absolute right-0.5 top-0.5">
                                    gofly.com
                                </div>
                            )}

                            {rightIcon && (
                                <button
                                    type="button"
                                    onClick={rightIconOnClick}
                                    className="cursor-pointer absolute right-3 top-1/2 -translate-y-1/2"
                                    aria-label="Input action"
                                >
                                    {typeof rightIcon === "string" ? (
                                        <img src={rightIcon} alt="" className="cursor-pointer" />
                                    ) : (
                                        rightIcon
                                    )}
                                </button>
                            )}
                            {leftIcon && (
                                <div
                                    onClick={rightIconOnClick}
                                    className="cursor-pointer absolute left-3 top-1/2 -translate-y-1/2"
                                >
                                    {leftIcon}
                                </div>
                            )}
                            {type === "password" && (
                                <button
                                    className="absolute right-3 top-1/2 -translate-y-1/2"
                                    type="button"
                                    onClick={togglePasswordVisibility}
                                >
                                    {!isPasswordVisible ? (
                                        <EyeOff size={20} color="#87909E" />
                                    ) : (
                                        <Eye size={20} color="#87909E" />
                                    )}
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    <textarea
                        disabled={disabled}
                        id={name}
                        name={name}
                        placeholder={placeholder}
                        value={value ?? ""}
                        onChange={onChange}
                        className={`${
                            disabled ? "cursor-not-allowed" : ""
                        } common-input-text ${commonClass} px-3 pb-3 pt-1.5 h-fit -mb-1.75 w-full outline-none focus:outline-none`}
                        rows={rows}
                        {...(register && register(name, validationRules))}
                    />
                )}
                {errorMessage && error && (
                    <AnimatePresence>
                        <motion.p
                            key="error-message"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.2, ease: "easeInOut" }}
                            className={`${errorMessageClassName} mt-1 flex items-center gap-x-1`}
                        >
                            <span className="size-4 min-w-4 flex items-center justify-center">
                                <InfoIcon color="red" size="16" />
                            </span>
                            {String(errorMessage)}
                        </motion.p>
                    </AnimatePresence>
                )}
            </div>
        );
    }
);

CommonInput.displayName = "CommonInput";

export default CommonInput;
