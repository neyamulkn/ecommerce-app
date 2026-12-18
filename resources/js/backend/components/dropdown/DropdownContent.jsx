"use client";
import { motion } from "framer-motion";

const DropdownContent = ({
    isOpen = true,
    content = <></>,
    isWidthFull = false,
    contentClassName = "rounded-xl",
    closeDropdown,
}) => {
    // Animation variants for the dropdown menu
    const dropdownVariants = {
        open: {
            opacity: 1,
            y: 0,
            transition: { duration: 0.3, ease: "easeOut" },
        },
        closed: {
            opacity: 0,
            y: -10,
            transition: { duration: 0.5, ease: "easeIn" },
        },
        exit: {
            opacity: 0,
            y: -10,
            transition: { duration: 0.2 },
        },
    };

    return (
        <motion.div
            initial="closed"
            animate={isOpen ? "open" : "closed"}
            exit="exit"
            variants={dropdownVariants}
            className={`dropDownBg shadow-custom-2xl ${
                isWidthFull ? "w-full" : ""
            } z-10 mt-px bg-white dark:bg-cDarkGray shadow-lg w-fit ring-1 ring-cGray200 ring-opacity-5 p-2 ${contentClassName}`}
        >
            <div onClick={() => closeDropdown && closeDropdown()} className="w-full">
                {/* Dropdown Content */}
                {content}
            </div>
        </motion.div>
    );
};

export default DropdownContent;
