import { CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { memo, useCallback, useMemo, useRef, useState } from "react";

import { getAdminCalendarDate } from "@backend/utils/adminDateTimeFormat";

import {
    DAYS,
    formatDisplayDate,
    isSameDay,
    MONTHS,
    parseDateValue,
    startOfDay,
    toDateInputValue,
} from "./DateInput";
import InputLabel from "./InputLabel";
import FreeDropDown from "../dropdown/FreeDropDown";

/**
 * Same trigger + popover mechanics as DateInput, but selects a range instead
 * of a single day: first click picks the anchor (also a valid 1-day
 * selection on its own), second click picks the other end and closes.
 */
function DateRangeInput({
    label,
    value,
    onChange,
    name,
    endName,
    minDate,
    maxDate,
    required = false,
    placeholder = "Select date(s)",
    displayFormat = "dd/mm/yyyy",
    noLabel = false,
    disabled = false,
    triggerClassName = "",
}) {
    const dropdownRef = useRef(null);
    const start = parseDateValue(value?.start);
    const end = parseDateValue(value?.end);
    const minimumDate = parseDateValue(minDate);
    const maximumDate = parseDateValue(maxDate);
    const resolvedEndName = endName || (name ? `${name}_end` : undefined);

    const handlePick = (nextStart, nextEnd) => {
        onChange?.({
            start: nextStart ? toDateInputValue(nextStart) : "",
            end: nextEnd ? toDateInputValue(nextEnd) : "",
        });
    };

    const handleClear = (e) => {
        e.stopPropagation();
        onChange?.({ start: "", end: "" });
    };

    const label_ = useMemo(() => {
        if (!start) return placeholder;
        if (!end || isSameDay(start, end)) return formatDisplayDate(start, displayFormat);
        return `${formatDisplayDate(start, displayFormat)} – ${formatDisplayDate(end, displayFormat)}`;
    }, [start, end, displayFormat, placeholder]);

    return (
        <div className="w-full">
            {!noLabel && <InputLabel label={label} required={required} />}
            {name ? (
                <input
                    type="hidden"
                    name={name}
                    required={required}
                    data-error={label ? `${label} is required` : undefined}
                    value={start ? toDateInputValue(start) : ""}
                    readOnly
                />
            ) : null}
            {resolvedEndName ? (
                <input
                    type="hidden"
                    name={resolvedEndName}
                    required={required}
                    value={end ? toDateInputValue(end) : ""}
                    readOnly
                />
            ) : null}
            <FreeDropDown
                ref={dropdownRef}
                isWidthFull={false}
                estimatedDropdownWidth={288}
                initialEstimatedDropdownHeight={340}
                align="left"
                onChildClickClose={false}
                button={
                    <div
                        className={`common-input-text common-input-height common-input-border flex w-full items-center justify-between rounded-lg border-slate-200 px-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white md:px-3 ${
                            disabled
                                ? "cursor-not-allowed opacity-60 pointer-events-none"
                                : "cursor-pointer"
                        } ${triggerClassName}`}
                    >
                        <span
                            className={start ? "text-slate-900 dark:text-white" : "text-slate-400"}
                        >
                            {label_}
                        </span>
                        <div className="ml-2 flex shrink-0 items-center gap-0.5">
                            {start && !required && !disabled && (
                                <button
                                    type="button"
                                    onClick={handleClear}
                                    title="Clear dates"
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
                    <RangeCalendarPicker
                        start={start}
                        end={end}
                        minDate={minimumDate}
                        maxDate={maximumDate}
                        onPick={handlePick}
                        closeDropdown={() => dropdownRef.current?.closeDropdown()}
                    />
                }
            />
        </div>
    );
}

function RangeCalendarPicker({ start, end, minDate, maxDate, onPick, closeDropdown }) {
    const today = getAdminCalendarDate();
    const [viewDate, setViewDate] = useState(start || today);
    const [anchor, setAnchor] = useState(null);
    const [hoverDate, setHoverDate] = useState(null);
    const containerRef = useRef(null);

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const isDateDisabled = useCallback(
        (date) => {
            if (minDate && startOfDay(date) < startOfDay(minDate)) return true;
            if (maxDate && startOfDay(date) > startOfDay(maxDate)) return true;
            return false;
        },
        [minDate, maxDate]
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
            cells.push({
                day: cells.length - firstDay - daysInMonth + 1,
                current: false,
                monthOffset: 1,
            });
        }

        return cells;
    }, [month, year]);

    const previewEnd = hoverDate || anchor;
    const rangeStart = anchor ? (anchor <= previewEnd ? anchor : previewEnd) : start;
    const rangeEnd = anchor ? (anchor <= previewEnd ? previewEnd : anchor) : end;

    const handleDayClick = (cellDate) => {
        if (isDateDisabled(cellDate)) return;

        if (!anchor) {
            setAnchor(cellDate);
            setHoverDate(null);
            onPick(cellDate, null);
            return;
        }

        const finalStart = anchor <= cellDate ? anchor : cellDate;
        const finalEnd = anchor <= cellDate ? cellDate : anchor;
        onPick(finalStart, finalEnd);
        setAnchor(null);
        setHoverDate(null);
        closeDropdown?.();
    };

    const goToPrev = () => setViewDate(new Date(year, month - 1, 1));
    const goToNext = () => setViewDate(new Date(year, month + 1, 1));

    return (
        <div ref={containerRef} className="w-72 select-none p-3">
            <div className="mb-3 flex items-center justify-between">
                <button
                    type="button"
                    onClick={goToPrev}
                    className="rounded-lg p-1.5 transition-colors hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E]"
                >
                    <ChevronLeft size={16} className="text-cGray600 dark:text-gray-300" />
                </button>
                <span className="rounded-lg px-2 py-1 text-sm font-medium text-cGray600 dark:text-white">
                    {MONTHS[month]} {year}
                </span>
                <button
                    type="button"
                    onClick={goToNext}
                    className="rounded-lg p-1.5 transition-colors hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E]"
                >
                    <ChevronRight size={16} className="text-cGray600 dark:text-gray-300" />
                </button>
            </div>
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
                    const isStart = isSameDay(rangeStart, cellDate);
                    const isEnd = isSameDay(rangeEnd, cellDate);
                    const isInRange =
                        rangeStart &&
                        rangeEnd &&
                        cellDate > startOfDayDate(rangeStart) &&
                        cellDate < startOfDayDate(rangeEnd);
                    const isEndpoint = isStart || isEnd;
                    const isToday = isSameDay(today, cellDate) && cell.current;

                    return (
                        <button
                            key={`${cell.day}-${index}`}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                                if (!cell.current)
                                    setViewDate(new Date(year, month + cell.monthOffset, 1));
                                handleDayClick(cellDate);
                            }}
                            onMouseEnter={() => anchor && setHoverDate(cellDate)}
                            className={`h-8 w-full text-xs transition-colors ${disabled ? "cursor-not-allowed text-cGray300 dark:text-gray-600" : "cursor-pointer"} ${
                                isEndpoint
                                    ? "bg-cPrimary600 font-medium text-white"
                                    : isInRange
                                      ? "bg-cPrimary50 text-cPrimary700 dark:bg-cPrimary900/30 dark:text-cPrimary300"
                                      : isToday
                                        ? "border border-cPrimary600 font-medium text-cPrimary600 hover:bg-[#E4ECFB] dark:hover:bg-[#2E2E2E]"
                                        : cell.current
                                          ? "text-cGray600 hover:bg-[#E4ECFB] dark:text-gray-300 dark:hover:bg-[#2E2E2E]"
                                          : "text-cGray300 hover:bg-[#E4ECFB] dark:text-gray-600 dark:hover:bg-[#2E2E2E]"
                            } ${isStart ? "rounded-l-lg" : ""} ${isEnd ? "rounded-r-lg" : ""} ${!isInRange && !isEndpoint ? "rounded-lg" : ""}`}
                        >
                            {cell.day}
                        </button>
                    );
                })}
            </div>
            {anchor ? (
                <p className="mb-2 text-center text-[11px] text-cPrimary600">
                    Start date selected. Pick an end date (optional).
                </p>
            ) : null}

            <div className="mt-2 border-t border-cGray100 pt-2 dark:border-[#2E2E2E]">
                <button
                    type="button"
                    onClick={() => {
                        if (isDateDisabled(today)) return;
                        setAnchor(null);
                        setHoverDate(null);
                        onPick(today, today);
                        closeDropdown?.();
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

function startOfDayDate(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export default memo(DateRangeInput);
