import { cn } from "@/backend/lib/utils";

import CommonTooltip from "../Tooltip";

const AddSectionCardHeader = ({
    paddingX = "px-4 md:px-4",
    title,
    children,
    icon,
    tooltipText,
    topRightComponent,
    desc,
    showShadow = false,
}) => {
    return (
        <div
            className={cn(
                "dark:bg-cDarkView bg-white rounded-br12 ",
                showShadow ? "shadow-custom-base" : "border common-border-color shadow-sales-report"
            )}
        >
            {/* Header Top Section */}
            <div className="px-4 py-3 flex items-center gap-y-3 flex-wrap justify-between md:px-4 border-b common-border-color">
                <div>
                    <div
                        className={`capitalize flex items-center gap-x-1 text-md-semibold dark-text dark:dark-text ${
                            icon ? "text-cGray700" : "text-cGray800 "
                        }`}
                    >
                        {icon && icon} {title}{" "}
                        {tooltipText && (
                            <span>
                                <CommonTooltip tooltipText={tooltipText} />
                            </span>
                        )}
                    </div>
                    {desc && (
                        <p className="text-cTextLightGray text-fs14 dark:text-cGray300">{desc}</p>
                    )}
                </div>

                {topRightComponent && (
                    <div className="flex items-start justify-start">{topRightComponent}</div>
                )}
            </div>

            {/* Content Section */}
            <div className={`flex flex-col py-4 ${paddingX} gap-y-4`}>{children}</div>
        </div>
    );
};

export default AddSectionCardHeader;
