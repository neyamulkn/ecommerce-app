"use client";
import { Check } from "lucide-react";

const SelectItem = ({
    list,
    selectedOption,
    handleSelect,
    searchTerm = "",
    height = "max-h-[300px]",
    label = "",
}) => {
    // Function to highlight matching parts of the label
    const highlightMatch = (label, search) => {
        if (!search || typeof label !== "string") return label;

        const searchLower = search.toLowerCase();
        const labelLower = label.toLowerCase();
        const index = labelLower.indexOf(searchLower);

        if (index === -1) return label;

        return (
            <>
                {label.substring(0, index)}
                <span className="font-bold text-cPrimary600">
                    {label.substring(index, index + search.length)}
                </span>
                {label.substring(index + search.length)}
            </>
        );
    };

    return (
        <div className={`overflow-y-auto ${height} z-10 custom-scroller`}>
            <ul className="p-1 space-y-1">
                {list?.length > 0 ? (
                    list.map((option, index) => (
                        <button
                            key={index}
                            type="button"
                            className={`w-full text-left py-2 px-3 cursor-pointer rounded-md hover:bg-cGray50 dark:hover:bg-cDarkGray transition-colors ${
                                selectedOption === option?.value
                                    ? "bg-cGray100 dark:bg-cDarkGray"
                                    : ""
                            }`}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleSelect?.(option?.value, option?.label);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    handleSelect?.(option?.value, option?.label);
                                }
                            }}
                        >
                            <div className="w-full flex items-center justify-between">
                                <div className="text-cGray600 font-medium dark:text-gray-200 text-sm truncate mr-2">
                                    {highlightMatch(option?.label, searchTerm)}
                                </div>
                                {selectedOption === option?.value && (
                                    <Check size={16} className="text-cPrimary600 shrink-0" />
                                )}
                            </div>
                        </button>
                    ))
                ) : (
                    <li className="py-3 w-full text-center text-cGray500 text-sm font-medium dark:text-gray-400">
                        {label ? `${label} not found!` : "No matches found."}
                    </li>
                )}
            </ul>
        </div>
    );
};

export default SelectItem;
