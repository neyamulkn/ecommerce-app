import CommonCheckbox from "../input/CommonCheckbox";
import CommonTooltip from "../Tooltip";

const TableHeader = ({
    headers = [],
    isShowCheckbox = false,
    checkboxClick,
    isAllSelected = false,
    headerAlignments = [],
    requiredHeaders = [],
}) => {
    const getAlignmentClass = (index) => {
        const alignment = headerAlignments[index] || "left";
        switch (alignment) {
            case "center":
                return "text-center";
            case "right":
                return "text-right";
            default:
                return "text-left";
        }
    };

    return (
        <thead className="rounded-xl">
            <tr className="border dark:border-cDarkCharcoal common-border-color bg-cGray50 dark:bg-cDarkGray">
                {isShowCheckbox && (
                    <th className="px-2 py-3 text-sm-semibold md:px-4 whitespace-nowrap text-cGray600 dark:text-[#DFDFDF] text-left">
                        <CommonTooltip tooltipText={isAllSelected ? "Deselect All" : "Select All"}>
                            <CommonCheckbox checked={isAllSelected} onChange={checkboxClick} />
                        </CommonTooltip>
                    </th>
                )}

                {headers?.length > 0 &&
                    headers.map((header, index) => (
                        <th
                            key={index}
                            className={`px-2 py-3 text-sm-semibold md:px-4 whitespace-nowrap text-cGray600 dark:text-[#DFDFDF] capitalize ${getAlignmentClass(
                                index
                            )}`}
                        >
                            {header}
                            {requiredHeaders[index] && <span className="text-cRed600 ml-1">*</span>}
                        </th>
                    ))}
            </tr>
        </thead>
    );
};

export default TableHeader;
