import Pagination from "@backend/components/pagination/ui/Pagination";

export default function DataTablePagination({ type = "simple", ...props }) {
    return <Pagination type={type} {...props} />;
}
