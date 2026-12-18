import { ChevronDown } from "lucide-react";
import { Children } from 'react';

import { useCollapse } from "@backend/builder/settings/controls/CollapseContext";

const GroupHeader = ({id, title, children, visible = true, defaultOpen = true, textColor = "text-gray-600 font-semibold", borderColor = "border-gray-300", borderSize = 1, className = "",}) => {
    const { toggleGroup, getGroupState } = useCollapse();

    const key = id || `group_header_${(title || "").replace(/\s+/g, "_")}`;

    const open = getGroupState(key, defaultOpen);
    if (!visible || Children.toArray(children).length === 0) return null;

    return (
        <div className={`mb-2 ${className}`}>
        <div
            onClick={() => toggleGroup(key, defaultOpen)}
            className="group flex items-center gap-1 -ml-1 cursor-pointer select-none pr-2 py-2 rounded-md transition-all duration-200 hover:bg-gray-100"
        >
            <ChevronDown
            size={16}
            className={`transition-transform duration-200 ${textColor} ${
                open ? "rotate-0" : "-rotate-90"
            }`}
            />

            <span className={`text-xs uppercase whitespace-nowrap ${textColor}`}>
            {title}
            </span>

            <div
            className={`flex-1 border-t ${borderColor}`}
            style={{ borderTopWidth: `${borderSize}px` }}
            />
        </div>

        <div
            className={`overflow-hidden transition-all duration-300 ease-in-out px-1 ${
            open ? "max-h-[1000px] opacity-100" : "max-h-0 opacity-0"
            }`}
        >
            {children}
        </div>
        </div>
    );
};

export default GroupHeader;
