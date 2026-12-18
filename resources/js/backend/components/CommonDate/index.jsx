import { useMemo } from "react";
import { formatDate as formatAdminDate, formatTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";

/**
 * Utility to format a date string into a readable object.
 */
const formatDate = (dateString) => {
    if (dateString instanceof Date) {
        dateString = dateString.toISOString();
    }
    // Handle null, undefined, or empty string
    if (!dateString || (typeof dateString === "string" && dateString.trim() === "")) {
        return {
            day: "Invalid date",
            date: "Invalid date",
        };
    }

    try {
        const date = new Date(dateString);

        // Check if the date is valid
        if (isNaN(date.getTime())) {
            return {
                day: "Invalid date",
                date: "Invalid date",
            };
        }

        const now = new Date();

        const isToday = getAdminDateInputValue(date) === getAdminDateInputValue(now);
        const time = formatTime(date);
        const datePart = formatAdminDate(date);

        return {
            dateTime: isToday ? `Today at ${time}` : `${datePart} at ${time}`,
            day: isToday ? "Today" : datePart,
            time,
        };
    } catch (error) {
        console.error("Error formatting date:", error, "Input:", dateString);
        return {
            day: "Invalid date",
            date: "Invalid date",
        };
    }
};

/**
 * Renders date and time on separate lines, optimized for tables.
 */
const TableDateTime = ({ createdAt }) => {
    const { day, time } = useMemo(() => formatDate(createdAt), [createdAt]);

    return (
        <>
            <p>{day}</p>
            <p>at {time}</p>
        </>
    );
};

/**
 * Responsive component: Shows full string on desktop,
 * stacked day/time on mobile.
 */
const CommonDateTime = ({ createdAt }) => {
    const { day, time, dateTime } = useMemo(() => formatDate(createdAt), [createdAt]);

    return (
        <>
            <span className="hidden md:block">{dateTime}</span>
            <p className="md:hidden">{day}</p>
            <p className="md:hidden">at {time}</p>
        </>
    );
};

/**
 * Returns just the formatted day string.
 */
const CommonDate = ({ createdAt }) => {
    const { day } = useMemo(() => formatDate(createdAt), [createdAt]);

    return day;
};

export { CommonDate, CommonDateTime, formatDate, TableDateTime };
