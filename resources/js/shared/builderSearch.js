export const BUILDER_SEARCH_EVENT = 'gofly:builder-search';
export const BUILDER_SEARCH_PARAM = 'q';

export const readBuilderSearch = () => {
    if (typeof window === 'undefined') return '';

    return new URLSearchParams(window.location.search).get(BUILDER_SEARCH_PARAM) || '';
};

export const publishBuilderSearch = (query) => {
    if (typeof window === 'undefined') return;

    window.dispatchEvent(new CustomEvent(BUILDER_SEARCH_EVENT, {
        detail: { query: String(query || '') },
    }));
};
