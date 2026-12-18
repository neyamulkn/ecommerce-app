import { Loader2 } from "lucide-react";

const colorDefinitions = {
    basic: { color: "bg-cGray200 dark:bg-cDarkGray", text: "text-cGray900 dark:text-cDarkText" },
    danger: { color: "bg-cRed600", text: "text-white" },
    primary: {
        color: "bg-cPrimary600",
        text: "text-cWhite",
        hover: "hover:bg-cPrimary700",
    },
    secondary: { color: "bg-custom-gradient", text: "text-cWhite" },
    success: {
        color: "bg-cSuccess600",
        text: "text-white",
        hover: "hover:bg-cSuccess700",
    },
    warning: { color: "bg-cOrange500", text: "text-white" },
    white: { color: "bg-cWhite", text: "text-cPrimary600" },
    BrandColor: { color: "bg-cPrimary600", text: "text-white" },
    disable: { color: "bg-cGray200 dark:bg-cDarkGray", text: "text-white" },
    FilterClearButton: { color: "bg-cWhite", text: "text-cPrimary600" },
    gray: {
        color: "bg-cGray100 dark:bg-cDarkGray",
        text: "text-cBlack300",
    },
    light: {
        color: "bg-cPrimary100 dark:bg-cPrimary700/30",
        text: "text-cPrimary700",
        hover: "hover:bg-cPrimary200/50 dark:hover:bg-cPrimary700/30",
    },
};

const CommonButton = ({
    label = "",
    onClick = () => {},
    width = "w-fit px-3.5",
    className = "",
    rightIcon = null, // Now expects a Lucide component or JSX
    rightIconCom = null,
    leftIcon = null, // Now expects a Lucide component or JSX
    leftIconCom = null,
    colorType = "primary",
    buttonSize = "md",
    type = "button",
    isDisabled = false,
    isLoading = false,
    loadingText = "Loading...",
    form,
    hideLabeOnMobile = false,
}) => {
    const {
        color: colorCode,
        text: textColorCode,
        hover: hoverColor,
    } = colorDefinitions[colorType] || colorDefinitions.primary;

    const sizeClasses = {
        xs: "max-h-[26px] min-h-[26px] py-4 rounded-br6",
        base: "max-h-[32px] min-h-[32px] rounded-br8",
        sm: "max-h-[36px] min-h-[36px] rounded-br8",
        md: "xl:max-h-[40px] xl:min-h-[40px] max-h-[36px] min-h-[36px] rounded-br8",
        "2md": "max-h-[42px] min-h-[42px] rounded-br8",
        lg: "md:max-h-[48px] md:min-h-[48px] max-h-[40px] min-h-[40px] rounded-br8",
        xl: "max-h-[56px] min-w-[56px] rounded-br8",
        "2xl": "max-h-[58px] min-w-[58px] rounded-br8",
        "3xl": "max-h-[64px] min-w-[64px] rounded-br8",
    };

    const disabledClasses =
        "opacity-20 dark:bg-[#282828] dark:text-[#616166] text-white cursor-not-allowed";

    // Check if there's any left-side icon content
    const hasLeftIcon = (leftIcon || leftIconCom) && !isLoading;
    const shouldHideLabelOnMobile = hasLeftIcon && hideLabeOnMobile;

    return (
        <button
            form={form}
            disabled={isDisabled || isLoading}
            type={type}
            className={`${colorCode} ${textColorCode} ${
                isDisabled ? disabledClasses : ""
            } ${hoverColor} cursor-pointer
       ${sizeClasses[buttonSize]}
       flex h-full ${
           rightIcon || rightIconCom || leftIcon ? "justify-between" : "justify-center"
       } whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 dark:text-white outline-none items-center gap-x-2 common-button transition-all duration-300 ease-in-out ${className} ${width}`}
            onClick={(e) => onClick(e)}
        >
            {/* Loading State */}
            {isLoading && <Loader2 className="animate-spin" size={18} />}

            {/* Left Icon Rendering */}
            {leftIcon && !isLoading && (
                <span className="flex items-center justify-center min-w-4.5">{leftIcon}</span>
            )}
            {leftIconCom && (
                <span className="flex items-center justify-center min-w-4.5">{leftIconCom}</span>
            )}

            {/* Label Logic */}
            {hasLeftIcon ? (
                <span className={shouldHideLabelOnMobile ? "hidden md:inline" : ""}>
                    {isLoading && loadingText ? loadingText : label}
                </span>
            ) : (
                <span>{isLoading && loadingText ? loadingText : label}</span>
            )}

            {/* Right Icon Rendering */}
            {rightIcon && !isLoading && (
                <span className="flex items-center justify-center min-w-4.5">{rightIcon}</span>
            )}
            {rightIconCom && (
                <span className="flex items-center justify-center min-w-4.5">{rightIconCom}</span>
            )}
        </button>
    );
};

export default CommonButton;
