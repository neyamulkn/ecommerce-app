import { CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getAdminCalendarDate } from "@backend/utils/adminDateTimeFormat";

import InputLabel from "./InputLabel";
import FreeDropDown from "../dropdown/FreeDropDown";

export const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
export const MONTHS = [
    "January", "February", "March", "April",
    "May", "June", "July", "August",
    "September", "October", "November", "December",
];
export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function DateInput({
    label,
    value,
    onChange,
    name,
    minDate,
    maxDate,
    required = false,
    placeholder = "dd/mm/yyyy",
    displayFormat = "dd/mm/yyyy",
    outputMode = "string",
    noLabel = false,
    disabled = false,
    triggerClassName = "",
}) {
    const dropdownRef = useRef(null);
    const selectedDate = parseDateValue(value);
    const minimumDate = parseDateValue(minDate);
    const maximumDate = parseDateValue(maxDate);

    const handleChange = (date) => {
        onChange?.(outputMode === "date" ? date : toDateInputValue(date));
        dropdownRef.current?.closeDropdown();
    };

    const handleClear = (e) => {
        e.stopPropagation();
        onChange?.(outputMode === "date" ? null : "");
    };

    return (
        <div className="w-full">
            {!noLabel && <InputLabel label={label} required={required} />}
            {name ? (
                <input
                    type="hidden"
                    name={name}
                    required={required}
                    data-error={label ? `${label} is required` : undefined}
                    value={selectedDate ? toDateInputValue(selectedDate) : ""}
                    readOnly
                />
            ) : null}
            <FreeDropDown
                ref={dropdownRef}
                isWidthFull={false}
                estimatedDropdownWidth={288}
                initialEstimatedDropdownHeight={320}
                align="left"
                onChildClickClose={false}
                button={
                    <div
                        className={`common-input-text common-input-height common-input-border flex w-full items-center justify-between rounded-lg border-slate-200 px-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white md:px-3 ${
                            disabled ? "cursor-not-allowed opacity-60 pointer-events-none" : "cursor-pointer"
                        } ${triggerClassName}`}
                    >
                        <span className={selectedDate ? "text-slate-900 dark:text-white" : "text-slate-400"}>
                            {selectedDate ? formatDisplayDate(selectedDate, displayFormat) : placeholder}
                        </span>
                        <div className="ml-2 flex shrink-0 items-center gap-0.5">
                            {selectedDate && !required && !disabled && (
                                <button
                                    type="button"
                                    onClick={handleClear}
                                    title="Clear date"
                                    className="rounded p-0.5 text-cGray400 transition-colors hover:bg-slate-100 hover:text-cGray600 dark:hover:bg-slate-700 dark:hover:text-gray-300"
                                >
                                    <X size={12} />
                                </button>
                            )}
                            <CalendarIcon size={15} className="text-cGray400" />
                        </div>
                    </div>
                }
                content={
                    <CalendarPicker
                        selected={selectedDate}
                        minDate={minimumDate}
                        maxDate={maximumDate}
                        onChange={handleChange}
                        closeDropdown={() => dropdownRef.current?.closeDropdown()}
                    />
                }
            />
        </div>
    );
}

function CalendarPicker({ selected, minDate, maxDate, onChange, closeDropdown }) {
    const today = getAdminCalendarDate();
    const [viewDate, setViewDate] = useState(selected || today);
    const [view, setView] = useState("days"); // 'days' | 'months' | 'years'
    const [focusedDate, setFocusedDate] = useState(selected || today);
    const containerRef = useRef(null);

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const yearRangeStart = Math.floor(year / 12) * 12;

    useEffect(() => {
        containerRef.current?.focus();
    }, []);

    const isDateDisabled = useCallback(
        (date) => {
            if (minDate && startOfDay(date) < startOfDay(minDate)) return true;
            if (maxDate && startOfDay(date) > startOfDay(maxDate)) return true;
            return false;
        },
        [minDate, maxDate],
    );

    const days = useMemo(() => {
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const daysInPrevMonth = new Date(year, month, 0).getDate();
        const cells = [];

        for (let index = firstDay - 1; index >= 0; index -= 1) {
            cells.push({ day: daysInPrevMonth - index, current: false, monthOffset: -1 });
        }
        for (let day = 1; day <= daysInMonth; day += 1) {
            cells.push({ day, current: true, monthOffset: 0 });
        }
        while (cells.length < 42) {
            cells.push({ day: cells.length - firstDay - daysInMonth + 1, current: false, monthOffset: 1 });
        }

        return cells;
    }, [month, year]);

    const handleKeyDown = (e) => {
        if (view !== "days") return;

        const fd = focusedDate || today;
        let next;

        switch (e.key) {
            case "ArrowLeft":
                e.preventDefault();
                next = new Date(fd);
                next.setDate(next.getDate() - 1);
                setFocusedDate(next);
                setViewDate(new Date(next.getFullYear(), next.getMonth(), 1));
                break;
            case "ArrowRight":
                e.preventDefault();
                next = new Date(fd);
                next.setDate(next.getDate() + 1);
                setFocusedDate(next);
                setViewDate(new Date(next.getFullYear(), next.getMonth(), 1));
                break;
            case "ArrowUp":
                e.preventDefault();
                next = new Date(fd);
                next.setDate(next.getDate() - 7);
                setFocusedDate(next);
                setViewDate(new Date(next.getFullYear(), next.getMonth(), 1));
                break;
            case "ArrowDown":
                e.preventDefault();
                next = new Date(fd);
                next.setDate(next.getDate() + 7);
                setFocusedDate(next);
                setViewDate(new Date(next.getFullYear(), next.getMonth(), 1));
                break;
            case "Enter":
                e.preventDefault();
                if (!isDateDisabled(fd)) onChange(fd);
                break;
            case "Escape":
                e.preventDefault();
                closeDropdown?.();
                break;
            case "PageUp":
                e.preventDefault();
                setViewDate(new Date(year, month - 1, 1));
                break;
            case "PageDown":
                e.preventDefault();
                setViewDate(new Date(year, month + 1, 1));
                break;
            default:
                break;
        }
    };

    const goToPrev = () => {
        if (view === "days") setViewDate(new Date(year, month - 1, 1));
        else if (view === "months") setViewDate(new Date(year - 1, month, 1));
        else setViewDate(new Date(yearRangeStart - 12, 0, 1));
    };

    const goToNext = () => {
        if (view === "days") setViewDate(new Date(year, month + 1, 1));
        else if (view === "months") setViewDate(new Date(year + 1, month, 1));
        else setViewDate(new Date(yearRangeStart + 12, 0, 1));
    };

    const toggleView = () => {
        if (view === "days") setView("months");
        else if (view === "months") setView("years");
        else setView("days");
    };

    return (
        <div
            ref={containerRef}
            tabIndex={-1}
            onKeyDown={handleKeyDown}
            className="w-72 select-none p-3 outline-none"
        >
            {/* Header */}
            <div className="mb-3 flex items-center justify-between">
                <button
                    type="button"
                    onClick={goToPrev}
                    className="rounded-lg p-1.5 transition-colors hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E]"
                >
                    <ChevronLeft size={16} className="text-cGray600 dark:text-gray-300" />
                </button>

                <button
                    type="button"
                    onClick={toggleView}
                    className="rounded-lg px-2 py-1 text-sm font-medium text-cGray600 transition-colors hover:bg-[#E4ECFB] dark:text-white dark:hover:bg-[#2E2E2E]"
                    title={view === "days" ? "Select month/year" : "Back to days"}
                >
                    {view === "days" && `${MONTHS[month]} ${year}`}
                    {view === "months" && year}
                    {view === "years" && `${yearRangeStart} – ${yearRangeStart + 11}`}
                </button>

                <button
                    type="button"
                    onClick={goToNext}
                    className="rounded-lg p-1.5 transition-colors hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E]"
                >
                    <ChevronRight size={16} className="text-cGray600 dark:text-gray-300" />
                </button>
            </div>

            {/* Days view */}
            {view === "days" && (
                <>
                    <div className="mb-1 grid grid-cols-7">
                        {DAYS.map((day) => (
                            <div
                                key={day}
                                className="py-1 text-center text-[11px] font-medium text-cGray400 dark:text-gray-500"
                            >
                                {day}
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-y-0.5">
                        {days.map((cell, index) => {
                            const cellDate = new Date(year, month + cell.monthOffset, cell.day);
                            const disabled = isDateDisabled(cellDate);
                            const isSelected = isSameDay(selected, cellDate);
                            const isToday = isSameDay(today, cellDate) && cell.current;
                            const isFocused = isSameDay(focusedDate, cellDate);

                            return (
                                <button
                                    key={`${cell.day}-${index}`}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => {
                                        if (disabled) return;
                                        if (!cell.current) {
                                            setViewDate(new Date(year, month + cell.monthOffset, 1));
                                        }
                                        setFocusedDate(cellDate);
                                        onChange(cellDate);
                                    }}
                                    className={`h-8 w-full rounded-lg text-xs transition-colors ${
                                        disabled
                                            ? "cursor-not-allowed text-cGray300 dark:text-gray-600"
                                            : "cursor-pointer"
                                    } ${
                                        isSelected
                                            ? "bg-cPrimary600 font-medium text-white"
                                            : isToday
                                              ? "border border-cPrimary600 font-medium text-cPrimary600 hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E]"
                                              : cell.current
                                                ? "text-cGray600 hover:bg-[#E4ECFB] dark:text-gray-300 dark:hover:bg-[#2E2E2E]"
                                                : "text-cGray300 hover:bg-[#E4ECFB] dark:text-gray-600 dark:hover:bg-[#2E2E2E]"
                                    } ${
                                        isFocused && !isSelected
                                            ? "ring-1 ring-cPrimary600 ring-offset-1 dark:ring-offset-slate-900"
                                            : ""
                                    }`}
                                >
                                    {cell.day}
                                </button>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Months view */}
            {view === "months" && (
                <div className="grid grid-cols-3 gap-1 py-1">
                    {MONTHS_SHORT.map((m, i) => {
                        const isSelected = selected && i === selected.getMonth() && year === selected.getFullYear();
                        const isCurrent = i === today.getMonth() && year === today.getFullYear();
                        return (
                            <button
                                key={m}
                                type="button"
                                onClick={() => {
                                    setViewDate(new Date(year, i, 1));
                                    setView("days");
                                }}
                                className={`rounded-lg py-2.5 text-xs font-medium transition-colors hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E] ${
                                    isSelected
                                        ? "bg-cPrimary600 text-white"
                                        : isCurrent
                                          ? "border border-cPrimary600 text-cPrimary600"
                                          : "text-cGray600 dark:text-gray-300"
                                }`}
                            >
                                {m}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Years view */}
            {view === "years" && (
                <div className="grid grid-cols-3 gap-1 py-1">
                    {Array.from({ length: 12 }, (_, i) => yearRangeStart + i).map((y) => {
                        const isSelected = selected && y === selected.getFullYear();
                        const isCurrent = y === today.getFullYear();
                        return (
                            <button
                                key={y}
                                type="button"
                                onClick={() => {
                                    setViewDate(new Date(y, month, 1));
                                    setView("months");
                                }}
                                className={`rounded-lg py-2.5 text-xs font-medium transition-colors hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E] ${
                                    isSelected
                                        ? "bg-cPrimary600 text-white"
                                        : isCurrent
                                          ? "border border-cPrimary600 text-cPrimary600"
                                          : "text-cGray600 dark:text-gray-300"
                                }`}
                            >
                                {y}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Footer */}
            <div className="mt-2 border-t border-cGray100 pt-2 dark:border-[#2E2E2E]">
                <button
                    type="button"
                    onClick={() => {
                        if (!isDateDisabled(today)) {
                            onChange(today);
                        }
                    }}
                    disabled={isDateDisabled(today)}
                    className="w-full rounded-lg py-1 text-xs font-medium text-cPrimary600 transition-colors hover:bg-[#E4ECFB] hover:text-cPrimary700 disabled:cursor-not-allowed disabled:text-cGray300 dark:hover:bg-[#2E2E2E]"
                >
                    Today
                </button>
            </div>
        </div>
    );
}

export function parseDateValue(value) {
    if (!value) return null;

    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));

    if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

export function toDateInputValue(date) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
    ].join("-");
}

export function formatDisplayDate(date, format) {
    const tokens = {
        dd: String(date.getDate()).padStart(2, "0"),
        mm: String(date.getMonth() + 1).padStart(2, "0"),
        MMMM: MONTHS[date.getMonth()],
        yyyy: String(date.getFullYear()),
    };

    return String(format)
        .replace(/MMMM/g, tokens.MMMM)
        .replace(/yyyy/g, tokens.yyyy)
        .replace(/dd/g, tokens.dd)
        .replace(/mm/g, tokens.mm);
}

export function isSameDay(left, right) {
    return (
        left &&
        right &&
        left.getDate() === right.getDate() &&
        left.getMonth() === right.getMonth() &&
        left.getFullYear() === right.getFullYear()
    );
}

export function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export default memo(DateInput);
