export default function LoadMoreButton({page, loading, meta = {}, loadMore, hasMore}){
    const moreAvailable = typeof hasMore === "boolean"
        ? hasMore
        : meta.has_more ?? (meta.last_page ? page < meta.last_page : false);

    if(!moreAvailable) return null;

    return (
        <div className="flex justify-center">
            <button type="button" onClick={loadMore} disabled={loading} className="h-9 rounded-br8 bg-cPrimary600 px-4 text-sm font-medium text-white transition hover:bg-cPrimary700 disabled:cursor-not-allowed disabled:opacity-50">
                {loading ? "Loading..." : "Load More"}
            </button>
        </div>
    );
}
