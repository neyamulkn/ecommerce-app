import usePagination from "./usePagination";
import Filters from "../ui/Filters";
import Pagination from "../ui/Pagination";

export default function DataFetchFilterWithPaginate({ endpoint, filterFields=null, manual = true, paginateType=null, perPage, minCharSearch, classes={}, Skeleton=null, renderItem}) {
    const { data, loading, meta, page, setPage, filters, setFilters, onSearch, loadMore, hasMore} = usePagination({endpoint, paginateType, perPage, manual, minCharSearch});
    return (
        <>
            {/* ===== FILTERS ===== */}
            {filterFields &&
            <div className={classes?.filter}>
                <Filters
                filters={filters}
                setFilters={setFilters}
                fields={filterFields}
                manual={manual}
                onSearch={onSearch} />
            </div> }
            {/* ===== LIST ===== */}
            <div className={classes?.layout}>
                {(loading && data?.length <= 0) ? (
                Skeleton ? ( Skeleton?.() ) : ( <p>Loading...</p> )
                ) : data?.length ? (
                data.map(renderItem)
                ) : (
                <p>No data found</p>
                )}
            </div>

            {/* ===== PAGINATION ===== */}
            {paginateType && data?.length > 0 && (
            <div className={classes?.pagination}>
                <Pagination meta={meta} page={page} setPage={setPage} type={paginateType} loading={loading} loadMore={loadMore} hasMore={hasMore} />
            </div>
            )}
        </>
    );
}
