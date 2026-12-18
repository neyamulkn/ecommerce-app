import { createContext, useEffect } from "react";

import usePagination from "@backend/components/pagination/helpers/usePagination";

export const PaginateContext = createContext(null);
export default function PaginateProvider({ endpoint, paginateType = "paginate", perPage, manual = true, minCharSearch = {}, children }) {

    const { data, loading, meta, page, setPage, filters, setFilters, onSearch,loadMore, hasMore} = usePagination({endpoint, paginateType, perPage, manual, minCharSearch});

    return (
        <PaginateContext.Provider value={{filters, setFilters, page, setPage, paginateType, loading, meta, onSearch, loadMore ,hasMore }}>
            {children(data, loading)}
        </PaginateContext.Provider>
    );
}
