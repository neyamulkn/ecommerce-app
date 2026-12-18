import { Home } from "lucide-react";
import React from "react";

const MediaPickerBreadcrumbs = ({ breadcrumbs, onOpenFolder }) => {
    return (
        <div className="mb-2 flex min-h-9 items-center gap-1 rounded bg-gray-100 px-2 text-xs overflow-x-auto whitespace-nowrap">
            <button type="button" onClick={() => onOpenFolder(null)} className="text-gray-600 hover:underline cursor-pointer flex items-center gap-1">
                <Home size={14} /> All Media
            </button>
            {breadcrumbs.map((item) => (
                <React.Fragment key={item.id}>
                    <span className="text-gray-400">/</span>
                    <button type="button" onClick={() => onOpenFolder(item.id)} className="text-gray-600 hover:underline cursor-pointer">
                        {item.name}
                    </button>
                </React.Fragment>
            ))}
        </div>
    );
};

export default React.memo(MediaPickerBreadcrumbs);
