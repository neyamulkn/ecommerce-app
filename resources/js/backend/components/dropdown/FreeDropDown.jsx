"use client";
import {
    forwardRef,
    memo,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";

import DropdownContent from "./DropdownContent";

// Singleton pattern to manage open dropdown state across instances
const DropdownManager = {
    currentOpenDropdown: null,
    closeCurrentDropdown() {
        if (this.currentOpenDropdown) {
            this.currentOpenDropdown();
            this.currentOpenDropdown = null;
        }
    },
    register(openHandler) {
        this.currentOpenDropdown = openHandler;
    },
};

const FreeDropDown = forwardRef(
    (
        {
            contentClassName,
            buttonShowCenter = true,
            isWidthFull = false,
            button,
            content = <></>,
            position = "bottom",
            dropdownOffset,
            onChildClickClose = false,
            setIsDropdownOpen,
            initialEstimatedDropdownHeight = 148,
            align = "right",
            estimatedDropdownWidth = 300,
        },
        ref
    ) => {
        const [isOpen, setIsOpen] = useState(false);
        const dropdownRef = useRef(null);
        const buttonRef = useRef(null);
        const [dynamicPosition, setDynamicPosition] = useState(position);
        const [dropdownPosition, setDropdownPosition] = useState(null);

        // Track if we're currently updating position to prevent recursive updates
        const isUpdatingPosition = useRef(false);

        // Store the original button position when dropdown opens
        const originalButtonRect = useRef(null);

        // Optimized position calculation
        const calculateOptimalPosition = useCallback(() => {
            if (!buttonRef.current) return null;

            const rect = buttonRef.current.getBoundingClientRect();
            const estimatedDropdownHeight = initialEstimatedDropdownHeight;
            const viewportHeight = window.innerHeight;
            const viewportWidth = window.innerWidth;

            const spaceAbove = rect.top;
            const spaceBelow = viewportHeight - rect.bottom;
            const minSpaceRequired = estimatedDropdownHeight + 20;

            let finalPosition;
            let top;
            let left;

            // Vertical Logic — use fixed coords, NO scrollY
            if (position === "bottom") {
                if (spaceBelow >= minSpaceRequired) {
                    finalPosition = "bottom";
                    top = rect.bottom; // no + window.scrollY
                } else {
                    finalPosition = "top";
                    top = rect.top - estimatedDropdownHeight; // no + window.scrollY
                }
            } else {
                if (spaceAbove >= minSpaceRequired) {
                    finalPosition = "top";
                    top = rect.top - estimatedDropdownHeight;
                } else {
                    finalPosition = "bottom";
                    top = rect.bottom;
                }
            }

            const dropdownWidth = isWidthFull ? Math.max(rect.width, 200) : estimatedDropdownWidth;

            if (align === "right") {
                left = rect.right - dropdownWidth; // no + window.scrollX
            } else {
                left = rect.left; // no + window.scrollX
            }

            // Viewport collision detection
            if (left + dropdownWidth > viewportWidth - 10)
                left = viewportWidth - dropdownWidth - 10;
            if (left < 10) left = 10;

            return { top, left, width: dropdownWidth, finalPosition };
        }, [position, initialEstimatedDropdownHeight, isWidthFull, align, estimatedDropdownWidth]);

        const updatePositionThrottled = useCallback(() => {
            if (isUpdatingPosition.current || !isOpen) return;
            isUpdatingPosition.current = true;

            requestAnimationFrame(() => {
                const positionData = calculateOptimalPosition();
                if (positionData) {
                    setDropdownPosition({
                        top: positionData.top,
                        left: positionData.left,
                        width: positionData.width,
                    });
                    setDynamicPosition(positionData.finalPosition);
                }
                isUpdatingPosition.current = false;
            });
        }, [calculateOptimalPosition, isOpen]);

        const openDropdown = useCallback(() => {
            DropdownManager.closeCurrentDropdown();
            if (buttonRef.current) {
                originalButtonRect.current = buttonRef.current.getBoundingClientRect();
            }

            const positionData = calculateOptimalPosition();
            if (!positionData) return;

            setDropdownPosition({
                top: positionData.top,
                left: positionData.left,
                width: positionData.width,
            });
            setDynamicPosition(positionData.finalPosition);
            setIsOpen(true);
            if (setIsDropdownOpen) setIsDropdownOpen(true);

            DropdownManager.register(() => {
                setIsOpen(false);
                if (setIsDropdownOpen) setIsDropdownOpen(false);
            });
        }, [calculateOptimalPosition, setIsDropdownOpen]);

        const closeDropdown = useCallback(() => {
            setIsOpen(false);
            if (setIsDropdownOpen) setIsDropdownOpen(false);
            originalButtonRect.current = null;
            DropdownManager.currentOpenDropdown = null;
        }, [setIsDropdownOpen]);

        useImperativeHandle(ref, () => ({
            closeDropdown,
        }));

        const toggleDropdown = useCallback(
            (e) => {
                e.stopPropagation();
                if (isOpen) {
                    closeDropdown();
                } else {
                    openDropdown();
                }
            },
            [isOpen, closeDropdown, openDropdown]
        );

        // Event Listeners for closing and repositioning
        useEffect(() => {
            if (!isOpen) return;

            const handleScroll = (e) => {
                const target = e.target;
                if (dropdownRef.current?.contains(target)) return;

                if (buttonRef.current) {
                    const rect = buttonRef.current.getBoundingClientRect();
                    const isButtonVisible = rect.top < window.innerHeight && rect.bottom > 0;
                    if (!isButtonVisible) {
                        closeDropdown();
                        return;
                    }
                }
                updatePositionThrottled();
            };

            const handleResize = () => {
                if (window.innerWidth !== document.documentElement.clientWidth) {
                    closeDropdown();
                } else {
                    updatePositionThrottled();
                }
            };

            window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
            window.addEventListener("resize", handleResize, { passive: true });
            document.addEventListener("scroll", handleScroll, { passive: true, capture: true });

            return () => {
                window.removeEventListener("scroll", handleScroll);
                window.removeEventListener("resize", handleResize);
                document.removeEventListener("scroll", handleScroll);
            };
        }, [isOpen, updatePositionThrottled, closeDropdown]);

        // Outside click detection
        useEffect(() => {
            if (!isOpen) return;

            const handleClickOutside = (event) => {
                const target = event.target;
                if (dropdownRef.current?.contains(target) || buttonRef.current?.contains(target)) {
                    return;
                }
                closeDropdown();
            };

            document.addEventListener("mousedown", handleClickOutside, { capture: true });
            return () =>
                document.removeEventListener("mousedown", handleClickOutside, { capture: true });
        }, [isOpen, closeDropdown]);

        return (
            <div ref={buttonRef} className="relative">
                <div
                    onClick={toggleDropdown}
                    className={`${buttonShowCenter ? "flex items-center justify-center" : ""} cursor-pointer`}
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleDropdown(e);
                        }
                    }}
                >
                    {button}
                </div>

                {isOpen &&
                    dropdownPosition &&
                    createPortal(
                        <div
                            ref={dropdownRef}
                            data-free-dropdown-portal
                            onPointerDown={(event) => event.stopPropagation()}
                            onMouseDown={(event) => event.stopPropagation()}
                            onClick={(event) => event.stopPropagation()}
                            style={{
                                position: "fixed",
                                zIndex: 99999,
                                top: `${dropdownPosition.top}px`,
                                left: `${dropdownPosition.left}px`,
                                minWidth: dropdownPosition.width,
                                // A Radix modal Dialog sets document.body's pointer-events
                                // to "none" while open to block background interaction.
                                // This dropdown is portaled to document.body too, so it
                                // inherits that unless explicitly re-enabled here.
                                pointerEvents: "auto",
                            }}
                            role="menu"
                        >
                            <DropdownContent
                                contentClassName={contentClassName}
                                isWidthFull={isWidthFull}
                                dropdownOffset={dropdownOffset}
                                position={dynamicPosition}
                                content={content}
                                closeDropdown={onChildClickClose ? closeDropdown : undefined}
                            />
                        </div>,
                        document.body
                    )}
            </div>
        );
    }
);

FreeDropDown.displayName = "FreeDropDown";

export default memo(FreeDropDown);
