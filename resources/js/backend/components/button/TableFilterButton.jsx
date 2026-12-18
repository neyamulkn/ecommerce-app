import FilterIcon from "@/backend/assets/svgIcon/FilterIcon";

const TableFilterButton = ({ isDropdownOpen, children }) => {
    return (
        <div className="relative">
            <button
                className={`outline-none py-2 pr-2 pl-3 flex items-center gap-x-1 rounded-lg border  text-sm font-medium  ${
                    isDropdownOpen
                        ? "text-cPrimary700 border-cPrimary700"
                        : "text-cGray600 dark-text common-border-color"
                }`}
            >
                <FilterIcon /> <span>Filters</span>
                {children}
            </button>
        </div>
    );
};

export default TableFilterButton;
