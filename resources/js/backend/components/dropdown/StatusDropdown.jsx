"use client";
/* eslint-disable react-hooks/exhaustive-deps */
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { statusStyleMap } from "@/backend/utils/statusStyleMap";

import InputLabel from "../input/InputLabel";
import SelectItem from "../input/SelectItem";

const StatusDropDown = ({
    label,
    showLabelGap = true,
    autoSelectAllow = true,
    options = [
        { value: "1", label: "Option 1" },
        { value: "2", label: "Option 2" },
        { value: "3", label: "Option 3" },
        { value: "4", label: "Option 4" },
        { value: "5", label: "Option 5" },
    ],
    onChange,
    placeholder = "Select an option",
    error = false,
    value,
    position = "auto",
    showBorder = true,
    width = "w-[132px] min-w-[125px]",
    maxHeight = "300px",
}) => {
    const [selectedOption, setSelectedOption] = useState(null);
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);
    const buttonRef = useRef(null);
    const [portal, setPortal] = useState(null);
    const [dropdownPosition, setDropdownPosition] = useState({
        top: 0,
        left: 0,
        width: 0,
        showAbove: false,
    });

    // Setup portal when component mounts
    useEffect(() => {
        setPortal(document.body);
    }, []);

    // Improved scroll lock - only blocks body scroll, not dropdown scroll
    useEffect(() => {
        if (isOpen) {
            const scrollY = window.scrollY;
            document.body.style.overflow = "hidden";
            document.body.style.paddingRight = "0px";
            document.body.dataset.scrollY = scrollY.toString();
        }

        return () => {
            if (document.body.dataset.scrollY) {
                document.body.style.overflow = "";
                document.body.style.paddingRight = "";
                delete document.body.dataset.scrollY;
            }
        };
    }, [isOpen]);

    // Dynamic position calculation
    const calculatePosition = () => {
        if (!buttonRef.current) return;

        const rect = buttonRef.current.getBoundingClientRect();
        const viewportHeight = window.innerHeight;
        const viewportWidth = window.innerWidth;
        const scrollY = window.scrollY;
        const scrollX = window.scrollX;

        const spaceAbove = rect.top;
        const spaceBelow = viewportHeight - rect.bottom;

        const estimatedDropdownHeight = Math.min(
            options.length * 40 + 20,
            parseInt(maxHeight.replace("px", ""))
        );

        let showAbove = false;
        let top = rect.bottom + scrollY;
        let left = rect.left + scrollX;

        if (position === "top") {
            showAbove = spaceAbove >= estimatedDropdownHeight;
            if (showAbove) {
                top = rect.top + scrollY - estimatedDropdownHeight;
            }
        } else if (position === "bottom") {
            showAbove = false;
        } else if (position === "auto") {
            if (spaceBelow >= estimatedDropdownHeight) {
                showAbove = false;
            } else if (spaceAbove >= estimatedDropdownHeight) {
                showAbove = true;
                top = rect.top + scrollY - estimatedDropdownHeight;
            } else {
                showAbove = spaceAbove > spaceBelow;
                if (showAbove) {
                    top = scrollY + 10;
                } else {
                    top = rect.bottom + scrollY;
                }
            }
        }

        const dropdownWidth = rect.width;
        if (left + dropdownWidth > viewportWidth + scrollX) {
            left = viewportWidth + scrollX - dropdownWidth - 10;
        }
        if (left < scrollX) {
            left = scrollX + 10;
        }

        setDropdownPosition({
            top,
            left,
            width: rect.width,
            showAbove,
        });
    };

    useEffect(() => {
        if (isOpen) {
            calculatePosition();

            const handleResize = () => calculatePosition();
            const handleScroll = () => calculatePosition();

            window.addEventListener("resize", handleResize);
            window.addEventListener("scroll", handleScroll);

            return () => {
                window.removeEventListener("resize", handleResize);
                window.removeEventListener("scroll", handleScroll);
            };
        }
    }, [isOpen, position, options.length, maxHeight]);

    const handleSelect = (value, label) => {
        if (autoSelectAllow) setSelectedOption(value);
        setIsOpen(false);
        if (onChange) {
            onChange(value, label);
        }
    };

    const handleClickOutside = (event) => {
        if (
            buttonRef.current &&
            !buttonRef.current.contains(event.target) &&
            !event
                .composedPath()
                .some(
                    (element) =>
                        element instanceof HTMLElement &&
                        element.classList.contains("dropdown-menu-portal")
                )
        ) {
            setIsOpen(false);
        }
    };

    useEffect(() => {
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    useEffect(() => {
        setSelectedOption(value);
    }, [value]);

    const getStatusStyles = (status = "") => {
        const key = status?.toString().toLowerCase() || "";
        return (
            statusStyleMap[key] || {
                text: "text-cGray700 bg-cGray100",
                svg: "fill-cGray700",
            }
        );
    };

    const { text } = getStatusStyles(selectedOption);

    return (
        <motion.div className={width} ref={dropdownRef}>
            {showLabelGap ? (
                <InputLabel label={label} error={error} />
            ) : (
                <div className="mt-s5"></div>
            )}

            <div className="relative">
                <div
                    ref={buttonRef}
                    className={`${text} text-sm-medium relative cursor-pointer flex justify-between items-center px-3 py-1 rounded-br16 ${
                        showBorder ? "border border-cGray10 dark:border-cGray700" : ""
                    }`}
                    onClick={(e) => {
                        e.stopPropagation();
                        setIsOpen(!isOpen);
                    }}
                >
                    <div className="w-[95%] overflow-hidden truncate">
                        {selectedOption
                            ? options?.find((option) => option?.value === selectedOption)?.label
                            : placeholder}
                    </div>
                    <div className="absolute inset-y-0 flex items-center px-2 pointer-events-none right-1">
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="10"
                            height="5"
                            viewBox="0 0 10 5"
                            fill="currentColor"
                            className={`transition-transform duration-200 ${
                                isOpen ? "rotate-180" : "rotate-0"
                            }`}
                        >
                            <path d="M4.99978 4.83312C4.92301 4.83356 4.84691 4.81885 4.77584 4.78982C4.70476 4.76079 4.64012 4.71801 4.58562 4.66395L1.08562 1.16395C0.975772 1.05411 0.914063 0.905125 0.914062 0.749783C0.914062 0.59444 0.975772 0.44546 1.08562 0.335616C1.19546 0.225772 1.34444 0.164062 1.49978 0.164062C1.65513 0.164062 1.80411 0.225772 1.91395 0.335616L4.99978 3.42728L8.08562 0.341449C8.19721 0.245884 8.34075 0.195947 8.48756 0.201618C8.63437 0.207288 8.77364 0.268149 8.87753 0.372038C8.98142 0.475926 9.04228 0.61519 9.04795 0.762002C9.05362 0.908813 9.00368 1.05236 8.90811 1.16395L5.40812 4.66395C5.29946 4.77172 5.15281 4.83247 4.99978 4.83312Z" />
                        </svg>
                    </div>
                </div>

                {isOpen &&
                    portal &&
                    createPortal(
                        <motion.div
                            initial={{
                                opacity: 0,
                                y: dropdownPosition.showAbove ? 10 : -10,
                                scale: 0.95,
                            }}
                            animate={{
                                opacity: 1,
                                y: 0,
                                scale: 1,
                            }}
                            exit={{
                                opacity: 0,
                                y: dropdownPosition.showAbove ? 10 : -10,
                                scale: 0.95,
                            }}
                            transition={{ duration: 0.15, ease: "easeOut" }}
                            className="dropdown-menu-portal z-9999 fixed border common-border-color dropDownBg rounded-br8 shadow-lg bg-white"
                            style={{
                                top: `${dropdownPosition.top}px`,
                                left: `${dropdownPosition.left}px`,
                                width: `${dropdownPosition.width}px`,
                                maxHeight: maxHeight,
                            }}
                        >
                            <div
                                className="overflow-y-auto overflow-x-hidden"
                                style={{ maxHeight: maxHeight }}
                            >
                                <SelectItem
                                    list={options}
                                    selectedOption={selectedOption}
                                    handleSelect={handleSelect}
                                />
                            </div>
                        </motion.div>,
                        portal
                    )}
            </div>
        </motion.div>
    );
};

export default StatusDropDown;
