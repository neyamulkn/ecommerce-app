"use client";

import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@backend/lib/utils";

import InputLabel from "./InputLabel";

export default function InputSelect({
    id,
    name,
    label = "",
    required = false,
    dataLabel,
    value,
    defaultValue = "",
    options = [],
    onChange,
    placeholder = "Select an option",
    error = false,
    disabled = false,
    tooltipText = "",
    className = "",
    triggerClassName = "",
    ariaLabel,
    portal = true,
}) {
    const wrapperRef = useRef(null);
    const dropdownRef = useRef(null);
    const [isOpen, setIsOpen] = useState(false);
    const [internalValue, setInternalValue] = useState(defaultValue);
    const [dropdownPosition, setDropdownPosition] = useState(null);
    const [portalTarget, setPortalTarget] = useState(null);
    const currentValue = value === undefined ? internalValue : value;
    const normalizedValue =
        currentValue === null || currentValue === undefined ? "" : String(currentValue);
    const selectedOption = useMemo(
        () => options.find((option) => String(option.value) === normalizedValue),
        [normalizedValue, options]
    );

    const updateDropdownPosition = useCallback(() => {
        const wrapper = wrapperRef.current;
        const rect = wrapper?.getBoundingClientRect();
        if (!wrapper || !rect) return;

        const gap = 4;
        const viewportPadding = 8;
        const availableBelow = window.innerHeight - rect.bottom - viewportPadding;
        const availableAbove = rect.top - viewportPadding;
        const opensUpward = availableBelow < 280 && availableAbove > availableBelow;
        const width = Math.min(Math.max(rect.width, 240), window.innerWidth - viewportPadding * 2);
        const viewportLeft = Math.min(
            Math.max(viewportPadding, rect.left),
            window.innerWidth - width - viewportPadding
        );
        const modalTarget = wrapper.closest(
            '[data-slot="dialog-content"], [data-slot="sheet-content"], [data-slot="drawer-content"]'
        );
        const target = modalTarget || document.body;
        const targetRect = modalTarget?.getBoundingClientRect();
        const offsetLeft = targetRect?.left || 0;
        const offsetTop = targetRect?.top || 0;

        setPortalTarget(target);
        setDropdownPosition({
            position: modalTarget ? "absolute" : "fixed",
            left: viewportLeft - offsetLeft,
            top: (opensUpward ? rect.top - gap : rect.bottom + gap) - offsetTop,
            width,
            transform: opensUpward ? "translateY(-100%)" : undefined,
            zIndex: 99999,
        });
    }, []);

    useEffect(() => {
        if (!isOpen) return undefined;

        const handleClickOutside = (event) => {
            const clickedInsideTrigger = wrapperRef.current?.contains(event.target);
            const clickedInsideDropdown = dropdownRef.current?.contains(event.target);

            if (!clickedInsideTrigger && !clickedInsideDropdown) {
                setIsOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || !portal) return undefined;

        updateDropdownPosition();
        const handlePositionChange = () => updateDropdownPosition();
        window.addEventListener("resize", handlePositionChange);
        window.addEventListener("scroll", handlePositionChange, true);

        return () => {
            window.removeEventListener("resize", handlePositionChange);
            window.removeEventListener("scroll", handlePositionChange, true);
        };
    }, [isOpen, portal, updateDropdownPosition]);

    const selectOption = (option) => {
        if (option.disabled) return;
        if (value === undefined) setInternalValue(option.value);
        onChange?.(option.value, option.label);
        setIsOpen(false);
    };

    return (
        <div ref={wrapperRef} className={`relative w-full ${className}`}>
            {name ? (
                <input
                    type="hidden"
                    name={name}
                    required={required}
                    value={normalizedValue}
                    data-label={dataLabel || label}
                    readOnly
                />
            ) : null}

            <InputLabel label={label} required={required} tooltipText={tooltipText} />

            <button
                id={id}
                type="button"
                disabled={disabled}
                aria-label={ariaLabel || label || placeholder}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-invalid={Boolean(error)}
                className={cn(
                    "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-left text-sm outline-none transition-colors focus-visible:border-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500",
                    disabled
                        ? "cursor-not-allowed bg-muted text-muted-foreground opacity-60"
                        : "cursor-pointer text-foreground",
                    error
                        ? "border-red-500 bg-red-50 dark:bg-red-950/30"
                        : isOpen
                          ? "border-blue-500 ring-1 ring-blue-500"
                          : disabled
                            ? "border-border"
                            : "border-border hover:border-slate-300 dark:hover:border-slate-600",
                    triggerClassName
                )}
                onClick={() => {
                    if (!isOpen && portal) updateDropdownPosition();
                    setIsOpen((current) => !current);
                }}
                onKeyDown={(event) => {
                    if (event.key === "Escape") setIsOpen(false);
                }}
            >
                <span className={selectedOption ? "truncate" : "truncate text-muted-foreground"}>
                    {selectedOption?.label || placeholder}
                </span>
                <ChevronDown
                    aria-hidden="true"
                    className={`size-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? "rotate-180" : ""
                    }`}
                />
            </button>

            {isOpen ? (
                <DropdownLayer
                    portal={portal}
                    position={dropdownPosition}
                    dropdownRef={dropdownRef}
                    portalTarget={portalTarget}
                >
                    {options.length ? (
                        options.map((option) => {
                            const selected = String(option.value) === normalizedValue;

                            return (
                                <button
                                    key={String(option.value)}
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    aria-disabled={Boolean(option.disabled)}
                                    disabled={option.disabled}
                                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors focus-visible:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-500 dark:focus-visible:bg-blue-950/40 hover:bg-blue-50 dark:hover:bg-blue-950/40 ${
                                        selected
                                            ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                                            : "text-foreground"
                                    } ${option.disabled ? "cursor-not-allowed opacity-50" : ""}`}
                                    onClick={() => selectOption(option)}
                                >
                                    <span className="min-w-0">
                                        <span className="block truncate">{option.label}</span>
                                        {option.description ? (
                                            <span className="block truncate text-xs text-muted-foreground">
                                                {option.description}
                                            </span>
                                        ) : null}
                                    </span>
                                    {selected ? (
                                        <Check className="size-4 shrink-0" aria-hidden="true" />
                                    ) : null}
                                </button>
                            );
                        })
                    ) : (
                        <p className="px-3 py-2 text-sm text-muted-foreground">
                            No options available
                        </p>
                    )}
                </DropdownLayer>
            ) : null}
        </div>
    );
}

function DropdownLayer({ portal, position, dropdownRef, portalTarget, children }) {
    const dropdown = (
        <div
            ref={dropdownRef}
            role="listbox"
            style={portal && position ? position : undefined}
            className={`${portal && position ? "pointer-events-auto" : "absolute left-0 right-0 z-50 mt-1"} max-h-64 overflow-y-auto rounded-lg border border-border bg-background py-1 shadow-lg`}
        >
            {children}
        </div>
    );

    return portal && position && portalTarget && typeof document !== "undefined"
        ? createPortal(dropdown, portalTarget)
        : dropdown;
}
