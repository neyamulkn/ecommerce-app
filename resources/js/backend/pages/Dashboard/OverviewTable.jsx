import { Eye, SquarePen, Trash2 } from "lucide-react";

import CommonListDropdown from "@/backend/components/dropdown/CommonListDropdown";
import CommonTable from "@/backend/components/table/CommonTable";

import { tableData } from "./tableData";
const headers = [
    { index: 1, name: "ID" },
    { index: 3, name: "Heder" },
    { index: 2, name: "Type" },
    { index: 4, name: "Status" },
    { index: 5, name: "Target" },
    { index: 6, name: "Limit" },
    { index: 7, name: "Reviewer" },
    { index: 8, name: "Action" },
];
const DashboardOverviewTable = () => {
    return (
        <CommonTable
            headers={headers?.map((header) => header?.name)}
            isLoading={false}
            tableList={tableData}
            topLeftComponent={<h6 className="font-medium text-lg">Overview Table</h6>}
            items={tableData?.slice(0, 10).map((item, index) => (
                <tr
                    key={index}
                    className={`common-table-row  border-b
            last:border-b-0
            common-border-color dark-text`}
                >
                    <td className="common-table-row-info">{item?.header}</td>
                    <td className="common-table-row-info">{item?.type}</td>
                    <td className="common-table-row-info">{item?.status}</td>
                    <td className="common-table-row-info">{item?.target}</td>
                    <td className="common-table-row-info">{item?.limit}</td>
                    <td className="common-table-row-info">{item?.reviewer}</td>
                    <td className="common-table-row-info">er</td>
                    <td className="common-table-row-info">
                        <CommonListDropdown
                            position={"bottom"}
                            width="w-[220px]"
                            items={[
                                {
                                    iconComponent: <Eye size={16} />,
                                    label: "Preview Product",
                                    onClick: () => alert("Preview Product"),
                                },
                                {
                                    iconComponent: <SquarePen size={16} />,
                                    label: "Update Item",
                                    onClick: () => alert("Update Item"),
                                },
                                {
                                    iconComponent: <Trash2 color="red" size={18} />,
                                    label: "Delete Item",
                                    onClick: () => alert("Delete Item"),
                                    isRed: true,
                                },
                            ]}
                        />
                    </td>
                </tr>
            ))}
        />
    );
};

export default DashboardOverviewTable;
