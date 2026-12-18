import { useState } from "react";

import api from "@backend/api/axios";
import { toastNotify } from "@backend/utils/toast";

import { getToggleColorClass, getToggleIconColorClass } from "./toggleStyles";

export default function StatusSwitch({
    status,
    id,
    table,
    setData = null,
    field = "status",
    disabled = false,
    title,
    label = null,
    activeLabel = "",
    inactiveLabel = "",
    activeIcon = null,
    inactiveIcon = null,
    activeColor = "green",
    inactiveColor = "gray",
}) {
    const [loading, setLoading] = useState(false);
    const hasStateLabels = Boolean(activeLabel || inactiveLabel);
    const stateLabel = status ? activeLabel : inactiveLabel;
    const stateIcon = status ? activeIcon : inactiveIcon;
    const trackColor = getToggleColorClass(
        status ? activeColor : inactiveColor,
        status ? "green" : "gray"
    );
    const iconColor = getToggleIconColorClass(
        status ? activeColor : inactiveColor,
        status ? "green" : "gray"
    );

    if (!setData) {
        return null;
    }

    async function handleStatusToggle(value) {
        try {
            setLoading(true);
            const response = await api.post("/helper/status/change", {
                table,
                id,
                status: value,
                field,
            });

            if (response.data.status) {
                setData((current) =>
                    current.map((item) =>
                        item.id === id ? { ...item, [field]: value } : item
                    )
                );
                toastNotify.success("Status updated successfully");
            } else {
                toastNotify.error(response.data.message || "Status update failed");
            }
        } catch (error) {
            console.error(error);
            toastNotify.error(error.response?.data?.message || "Status update failed");
        } finally {
            setLoading(false);
        }
    }

    return (
        <label
            className={`inline-flex items-center gap-2 ${
                disabled || loading ? "cursor-not-allowed opacity-60" : "cursor-pointer"
            }`}
            title={title}
        >
            <input
                type="checkbox"
                role="switch"
                className="peer sr-only"
                checked={status}
                aria-label={label || title || "Change status"}
                onChange={(event) => handleStatusToggle(event.target.checked)}
                disabled={loading || disabled}
            />
            <span
                className={`relative inline-flex shrink-0 items-center justify-center rounded-full shadow-inner transition-colors duration-200 ease-out peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 ${
                    hasStateLabels ? "h-7 min-w-16" : "h-[22px] w-[38px]"
                } ${trackColor}`}
            >
                {hasStateLabels ? (
                    <span
                        className={`flex h-full items-center justify-center whitespace-nowrap text-xs font-medium ${
                            status ? "pl-3 pr-8" : "pl-8 pr-3"
                        } ${
                            inactiveColor === "gray" && !status ? "text-gray-600" : "text-white"
                        }`}
                    >
                        {stateLabel}
                    </span>
                ) : null}
                <span
                    className={`absolute top-1/2 flex -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border border-black/10 bg-white shadow-sm transition-[left,box-shadow] duration-200 ease-out [&>svg]:max-h-3 [&>svg]:max-w-3 ${
                        hasStateLabels ? "h-5 w-5" : "h-4 w-4"
                    } ${iconColor}`}
                    style={{
                        left: status
                            ? hasStateLabels
                                ? "calc(100% - 24px)"
                                : "calc(100% - 19px)"
                            : hasStateLabels
                              ? "4px"
                              : "3px",
                    }}
                >
                    {stateIcon}
                </span>
            </span>
            {label ? <span className="text-sm text-gray-700">{label}</span> : null}
        </label>
    );
}
