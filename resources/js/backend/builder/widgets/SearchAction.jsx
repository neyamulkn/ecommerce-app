import { useEffect, useId, useState } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';
import {
    BUILDER_SEARCH_PARAM,
    publishBuilderSearch,
    readBuilderSearch,
} from '@/shared/builderSearch';

const searchPageUrl = (link, query, parameter) => {
    const value = String(link || '').trim();
    if (!/^(\/(?!\/)|https?:\/\/)/i.test(value)) return '';

    const url = new URL(value, window.location.origin);
    const queryParameter = /^[a-zA-Z0-9_-]+$/.test(String(parameter || '').trim())
        ? String(parameter).trim()
        : BUILDER_SEARCH_PARAM;
    url.searchParams.set(queryParameter, query);

    return url.origin === window.location.origin
        ? `${url.pathname}${url.search}${url.hash}`
        : url.toString();
};

export default function SearchAction({ data = {}, settings = {} }) {
    const [query, setQuery] = useState(readBuilderSearch);
    const generatedInputId = useId();
    const style = settings.searchAction || {};
    const showButton = data.showButton !== false;
    const height = Math.max(40, Number(style.height || 60));
    const radius = Math.max(0, Number(style.radius || 16));
    const buttonText = String(data.buttonText || '').trim();
    const buttonIcon = String(data.buttonIcon || '').trim();
    const visibleButtonText = buttonText || (buttonIcon ? '' : 'Search');

    useEffect(() => {
        const handleNavigation = () => {
            const nextQuery = readBuilderSearch();
            setQuery(nextQuery);
            publishBuilderSearch(nextQuery);
        };

        window.addEventListener('popstate', handleNavigation);
        return () => window.removeEventListener('popstate', handleNavigation);
    }, []);

    const filterPage = (value) => {
        const normalized = String(value || '').trim();
        const url = new URL(window.location.href);

        if (normalized) url.searchParams.set(BUILDER_SEARCH_PARAM, normalized);
        else url.searchParams.delete(BUILDER_SEARCH_PARAM);

        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        publishBuilderSearch(value);
    };

    const handleChange = (value) => {
        setQuery(value);
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        const normalized = query.trim();
        const destination = normalized
            ? searchPageUrl(data.customLink, normalized, data.queryParameter)
            : '';

        if (destination) {
            window.location.assign(destination);
            return;
        }

        filterPage(query);
    };

    return (
        <form
            role="search"
            onSubmit={handleSubmit}
            className="mx-auto w-full"
            style={{ maxWidth: `${Math.max(280, Number(style.maxWidth || 620))}px` }}
        >
            <label className="sr-only" htmlFor={data.inputId || generatedInputId}>
                {data.label || 'Search'}
            </label>
            <div
                className="relative flex w-full items-center border transition focus-within:ring-2"
                style={{
                    height: `${height}px`,
                    borderRadius: `${radius}px`,
                    backgroundColor: style.inputBackground || '#ffffff',
                    borderColor: style.borderColor || '#dbe3ee',
                    '--tw-ring-color': style.focusColor || '#2563eb',
                }}
            >
                {data.icon ? (
                    <DynamicIcon
                        name={data.icon}
                        size={Math.max(14, Number(style.iconSize || 18))}
                        className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2"
                        color={style.iconColor || '#64748b'}
                    />
                ) : null}
                <input
                    id={data.inputId || generatedInputId}
                    type="search"
                    value={query}
                    onChange={(event) => handleChange(event.target.value)}
                    placeholder={data.placeholder || 'Search...'}
                    className="h-full min-w-0 flex-1 border-0 bg-transparent outline-none"
                    style={{
                        paddingLeft: data.icon ? '52px' : '18px',
                        paddingRight: '12px',
                        color: style.textColor || '#0f172a',
                    }}
                />

                {showButton ? (
                    <button
                        type="submit"
                        aria-label={visibleButtonText || data.label || 'Search'}
                        title={visibleButtonText || data.label || 'Search'}
                        className={`mr-1.5 inline-flex max-w-[45%] shrink-0 items-center justify-center gap-2 font-semibold transition hover:brightness-95 ${visibleButtonText ? 'px-5' : 'px-3'}`}
                        style={{
                            height: `${Math.max(32, height - 12)}px`,
                            minWidth: visibleButtonText ? undefined : `${Math.max(32, height - 12)}px`,
                            borderRadius: `${Math.max(0, radius - 5)}px`,
                            backgroundColor: style.buttonBackground || '#2563eb',
                            color: style.buttonTextColor || '#ffffff',
                        }}
                    >
                        {visibleButtonText || null}
                        {buttonIcon ? <DynamicIcon name={buttonIcon} size={17} /> : null}
                    </button>
                ) : null}
            </div>
        </form>
    );
}
