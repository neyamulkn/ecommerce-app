"use client";
import { useState } from "react";

const colorDefinitions = {
    basic: {
        normalText: "text-cGray500",
        normalBg: "bg-white dark:bg-[#282828]",
        hoverBg: "hover:bg-cGray50 dark:hover:bg-cDarkLight",
        normalBorder: "border-cGray200 dark:border-cDarkCharcoal",
        hoverText: "text-cGray600",
        hoverBorder: "",
    },
    danger: {
        normalText: "text-cRed500 dark:text-cRed600",
        hoverBg: "",
        normalBorder: "border border-cRed300 dark:border-cRed600",
        hoverText: "text-cRed500",
        hoverBorder: "",
    },
    primary: {
        normalText: "text-cPrimary600",
        hoverBorder: "hover:border-cPrimary700",
        hoverBg: "hover:bg-cPrimary100 dark:hover:bg-cDarkLight",
        normalBorder: "border-cPrimary600",
        hoverText: "hover:",
    },
    secondary: {
        normalText: "text-cGray500",
        hoverBg: "hover:bg-cGray50 dark:hover:bg-cDarkLight",
        normalBorder: "border-cGray300 dark:border-cDarkCharcoal",
        hoverText: "hover:text-[#2166F0]",
        hoverBorder: "hover:border-[#6A98F5]",
    },
    success: {
        normalText: "",
        hoverBg: "",
        normalBorder: "bg-cSuccess",
        hoverText: "text-white",
        hoverBorder: "",
    },
    warning: {
        normalText: "text-cWarning600 dark:text-cWarning600",
        hoverBg: "",
        normalBorder: "border border-cWarning600",
        hoverText: "text-cWarning600",
        hoverBorder: "",
    },
    white: {
        normalText: "",
        hoverBg: "",
        normalBorder: "bg-cCard",
        hoverText: "text-cBrandColor",
        hoverBorder: "",
    },
    BrandColor: {
        normalText: "",
        hoverBg: "",
        normalBorder: "bg-cBrandColor",
        hoverText: "text-white",
        hoverBorder: "",
    },
    disable: {
        normalText: "",
        hoverBg: "",
        normalBorder: "bg-cGrey",
        hoverText: "text-white",
        hoverBorder: "",
    },
    FilterClearButton: {
        normalText: "",
        hoverBg: "",
        normalBorder: "bg-cMainWhite",
        hoverText: "text-cBrand",
        hoverBorder: "",
    },
    normal: {
        normalText: "text-cGray500",
        hoverBg: "",
        normalBorder: "border-cGray300",
        hoverText: "",
        hoverBorder: "",
    },
    ghost: {
        normalText: "text-cPrimary700",
        hoverBg: "hover:bg-cPrimary100 dark:hover:bg-cDarkLight",
        normalBorder: "border-cPrimary300",
        hoverText: "hover:text-cPrimary700",
        hoverBorder: "hover:border-transparent",
    },
};

const SecondaryButton = ({
    leftIcon = null,
    leftSvgIcon,
    rightIcon = null,
    label = "",
    onClick = () => {},
    buttonSize = "md",
    isDisabled = false,
    colorType = "basic",
    className = "",
}) => {
    const [isHover, setIsHover] = useState(false);

    const {
        normalText,
        normalBorder,
        normalBg,
        hoverBg,
        hoverText: textColorCode,
        hoverBorder,
    } = colorDefinitions[colorType] || colorDefinitions.primary;

    const sizeClasses = {
        xs: "max-h-[26px] h-[26px] min-w-12 rounded-br6 py-4 px-2.5",
        sm: "max-h-[36px] min-h-[36px] rounded-br8 px-s16",
        md: "xl:max-h-[40px] xl:min-h-[40px] max-h-[36px] min-h-[36px] rounded-br8 px-s16",
        "2md": "max-h-[42px] min-h-[42px] rounded-br8 px-s16",
        lg: "max-h-[40px] min-h-[40px] md:max-h-[48px] md:min-h-[48px] rounded-br8 px-s16",
        xl: "max-h-[56px] min-w-[56px] rounded-br8 px-s16",
        "2xl": "max-h-[58px] min-w-[58px] rounded-br8 px-s16",
        "3xl": "max-h-[64px] min-w-[64px] rounded-br8 px-s16",
    };

    const commonCardClasses = `flex min-w-fit ${normalBg} ${hoverBg} ${normalBorder} dark-text ${normalText} ${textColorCode} justify-center items-center dark:bg-cDarkLight w-fit border-[1px] ${hoverBorder} gap-x-2 ${
        sizeClasses[buttonSize]
    } ${
        isDisabled
            ? "cursor-not-allowed opacity-60 dark:bg-[#282828] dark:text-[#616166]"
            : "cursor-pointer"
    } ${className}`;

    const commonTextClasses = `flex justify-center items-center common-button ${
        leftIcon ? "mt-s2" : ""
    }`;

    return (
        <button
            onMouseEnter={() => setIsHover(true)}
            onMouseLeave={() => setIsHover(false)}
            disabled={isDisabled}
            onClick={onClick}
            type="button"
            className={commonCardClasses}
        >
            {leftSvgIcon}
            <div className={commonTextClasses}>{label}</div>
            {rightIcon}
        </button>
    );
};

export default SecondaryButton;
