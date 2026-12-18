"use client";
import { Loader2, Search, X } from "lucide-react";

const CommonSearchBox = ({
    placeholder = "Search",
    isWidthFull = false,
    value = "",
    buttonSize = "sm",
    onChange,
    isDisabled = false,
    searchOnClear,
    autoFocus = true,
    isLoadingSearch = false, // Received as a prop instead of Redux
}) => {
    const sizeClasses = {
        base: "max-h-[32px] min-h-[32px]",
        sm: "max-h-[36px] min-h-[36px]",
        md: "max-h-[40px] min-h-[40px]",
        "2md": "max-h-[42px] min-h-[42px]",
        lg: "md:max-h-[48px] md:min-h-[48px] max-h-[40px] min-h-[40px]",
        xl: "max-h-[56px] min-w-[56px]",
        "2xl": "max-h-[58px] min-w-[58px]",
        "3xl": "max-h-[64px] min-w-[64px]",
    };

    const hasValue = value !== "" && value !== undefined && value !== null;

    return (
        <div className="relative">
            {/* Search Icon */}
            <div className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none">
                <Search size={18} className="text-gray-400 dark:text-gray-500" />
            </div>

            <input
                type="text"
                placeholder={placeholder}
                autoFocus={autoFocus}
                value={value}
                disabled={isDisabled}
                onChange={(e) => onChange && onChange(e.target.value)}
                className={`common-border placeholder:text-sm focus:border-cPrimary700 ${
                    isWidthFull ? "w-full" : "md:w-82.5"
                } rounded-br8 pl-9 common-input-text h-fit pr-8 ${
                    sizeClasses[buttonSize]
                } outline-none focus:outline-none transition-all`}
            />

            <div className="absolute inset-y-0 right-0 pr-2 flex items-center gap-x-1">
                {/* Loading Spinner */}
                {isLoadingSearch && <Loader2 className="animate-spin text-cGray400" size={18} />}

                {/* Clear Button */}
                {hasValue && !isLoadingSearch && (
                    <button
                        type="button"
                        aria-label="Clear search"
                        className="cursor-pointer"
                        onClick={() => {
                            if (searchOnClear) {
                                searchOnClear("");
                                return;
                            }
                            onChange?.("");
                        }}
                    >
                        <X
                            size={16}
                            className="text-cGray400 hover:text-cGray700 dark:text-cGray400 dark:hover:text-white transition-colors"
                        />
                    </button>
                )}
            </div>
        </div>
    );
};

export default CommonSearchBox;
