import { getToggleColorClass, getToggleIconColorClass } from "./toggleStyles";
import CommonTooltip from "../../Tooltip";

const sizes = {
    sm: {
        track: "h-[18px] w-8",
        labeledTrack: "h-[22px] min-w-14",
        thumb: "h-3 w-3",
        labeledThumb: "h-4 w-4",
        activeLabelPadding: "pl-2 pr-6",
        inactiveLabelPadding: "pl-6 pr-2",
        thumbPixels: 12,
        insetPixels: 3,
        labeledThumbPixels: 16,
        labeledInsetPixels: 3,
    },
    md: {
        track: "h-[22px] w-[38px]",
        labeledTrack: "h-7 min-w-16",
        thumb: "h-4 w-4",
        labeledThumb: "h-5 w-5",
        activeLabelPadding: "pl-3 pr-8",
        inactiveLabelPadding: "pl-8 pr-3",
        thumbPixels: 16,
        insetPixels: 3,
        labeledThumbPixels: 20,
        labeledInsetPixels: 4,
    },
    lg: {
        track: "h-7 w-12",
        labeledTrack: "h-8 min-w-20",
        thumb: "h-5 w-5",
        labeledThumb: "h-6 w-6",
        activeLabelPadding: "pl-3 pr-10",
        inactiveLabelPadding: "pl-10 pr-3",
        thumbPixels: 20,
        insetPixels: 4,
        labeledThumbPixels: 24,
        labeledInsetPixels: 4,
    },
};

export default function ToggleButton({
    label = null,
    isActive = false,
    onClick,
    tooltipText,
    size = "md",
    tooltip = true,
    activeColor = "green",
    inactiveColor = "gray",
    activeLabel = "",
    inactiveLabel = "",
    activeIcon = null,
    inactiveIcon = null,
    disabled = false,
    title,
}) {
    const sizeClasses = sizes[size] || sizes.md;
    const stateLabel = isActive ? activeLabel : inactiveLabel;
    const stateIcon = isActive ? activeIcon : inactiveIcon;
    const hasStateLabels = Boolean(activeLabel || inactiveLabel);
    const trackColor = getToggleColorClass(
        isActive ? activeColor : inactiveColor,
        isActive ? "green" : "gray"
    );
    const iconColor = getToggleIconColorClass(
        isActive ? activeColor : inactiveColor,
        isActive ? "green" : "gray"
    );

    return (
        <div className={`inline-flex items-center ${label ? "gap-2" : ""}`}>
            <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label={tooltipText || label || title || "Toggle setting"}
                title={title}
                disabled={disabled}
                className={`relative shrink-0 rounded-full shadow-inner transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 ${
                    hasStateLabels ? sizeClasses.labeledTrack : sizeClasses.track
                } ${trackColor} ${
                    disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                }`}
                onClick={(event) => {
                    event.stopPropagation();
                    onClick?.(!isActive);
                }}
            >
                {hasStateLabels ? (
                    <span
                        className={`flex h-full items-center justify-center whitespace-nowrap text-xs font-medium ${
                            isActive
                                ? sizeClasses.activeLabelPadding
                                : sizeClasses.inactiveLabelPadding
                        } ${inactiveColor === "gray" && !isActive ? "text-gray-600" : "text-white"}`}
                    >
                        {stateLabel}
                    </span>
                ) : null}
                <span
                    className={`absolute top-1/2 flex -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border border-black/10 bg-white shadow-sm transition-[left,box-shadow] duration-200 ease-out [&>svg]:max-h-3 [&>svg]:max-w-3 ${
                        hasStateLabels ? sizeClasses.labeledThumb : sizeClasses.thumb
                    } ${iconColor}`}
                    style={{
                        left: isActive
                            ? `calc(100% - ${
                                  (hasStateLabels
                                      ? sizeClasses.labeledThumbPixels
                                      : sizeClasses.thumbPixels) +
                                  (hasStateLabels
                                      ? sizeClasses.labeledInsetPixels
                                      : sizeClasses.insetPixels)
                              }px)`
                            : `${
                                  hasStateLabels
                                      ? sizeClasses.labeledInsetPixels
                                      : sizeClasses.insetPixels
                              }px`,
                    }}
                >
                    {stateIcon}
                </span>
            </button>

            {label ? (
                <span className="inline-flex items-center gap-2 text-sm-medium text-cGray600 dark-text">
                    {label}
                    {tooltip ? (
                        <CommonTooltip tooltipText={tooltipText || label} />
                    ) : null}
                </span>
            ) : null}
        </div>
    );
}
