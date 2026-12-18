import { lazy, useContext } from 'react';

import InfiniteScroll from './InfiniteScroll';
import LoadMoreButton from './LoadMoreButton';
import { PaginateContext } from '../helpers/PaginateProvider';
const Simple = lazy(() => import('./Simple'));
const PageNumbers = lazy(() => import("./PageNumbers"));

const PAGINATION_MAP = {
    paginate: PageNumbers,
    simple: Simple,
    loadMoreButton: LoadMoreButton,
    infiniteScroll: InfiniteScroll
};

export default function Pagination4() {
    const {loading, meta, page, setPage, paginateType, loadMore , hasMore} = useContext(PaginateContext);
    const Component = PAGINATION_MAP[paginateType];
    return Component ? <Component meta={meta} page={page} setPage={setPage} type={paginateType} loading={loading} loadMore={loadMore} hasMore={hasMore} /> : null;
}
