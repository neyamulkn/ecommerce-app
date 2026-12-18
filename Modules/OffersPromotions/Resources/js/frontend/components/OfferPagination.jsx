import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

const pagesAround = (current, last) => [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page > 0 && page <= last)
    .sort((first, second) => first - second);

export default function OfferPagination({ meta = {}, onPageChange, label = 'Pages' }) {
    const currentPage = Number(meta.current_page || 1);
    const lastPage = Number(meta.last_page || 1);
    if (lastPage <= 1) return null;
    const pages = pagesAround(currentPage, lastPage);

    return (
        <>
            <nav className="mt-10 flex items-center justify-center gap-2 sm:hidden" aria-label={label}>
                <PageButton label="First page" disabled={currentPage <= 1} onClick={() => onPageChange(1)}><ChevronsLeft size={18} /></PageButton>
                <PageButton label="Previous page" disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}><ChevronLeft size={18} /></PageButton>
                <span className="min-w-20 text-center text-sm font-bold text-slate-700">{currentPage} / {lastPage}</span>
                <PageButton label="Next page" disabled={currentPage >= lastPage} onClick={() => onPageChange(currentPage + 1)}><ChevronRight size={18} /></PageButton>
                <PageButton label="Last page" disabled={currentPage >= lastPage} onClick={() => onPageChange(lastPage)}><ChevronsRight size={18} /></PageButton>
            </nav>

            <nav className="mt-10 hidden items-center justify-center gap-2 sm:flex" aria-label={label}>
                <PageButton label="Previous page" disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}><ChevronLeft size={18} /></PageButton>
                {pages.map((page, index) => (
                    <span key={page} className="contents">
                        {index > 0 && page - pages[index - 1] > 1 ? <span className="px-1 text-slate-400">...</span> : null}
                        <button
                            type="button"
                            aria-current={page === currentPage ? 'page' : undefined}
                            onClick={() => onPageChange(page)}
                            className={`size-10 rounded-xl text-sm font-bold ${page === currentPage ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white hover:border-blue-300'}`}
                        >
                            {page}
                        </button>
                    </span>
                ))}
                <PageButton label="Next page" disabled={currentPage >= lastPage} onClick={() => onPageChange(currentPage + 1)}><ChevronRight size={18} /></PageButton>
            </nav>
        </>
    );
}

function PageButton({ label, children, ...props }) {
    return (
        <button type="button" aria-label={label} title={label} className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white hover:border-blue-300 disabled:cursor-not-allowed disabled:opacity-40" {...props}>
            {children}
        </button>
    );
}
