import { Handshake, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import ClientLogoCard from '../../components/ClientLogoCard';
import { getClients } from '../../services/businessShowcaseClientService';

const pageNumbers = (current, last) => [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page >= 1 && page <= last)
    .sort((left, right) => left - right);

const relationshipOptions = [
    { value: '', label: 'All' },
    { value: 'client', label: 'Clients' },
    { value: 'partner', label: 'Partners' },
];

export default function ClientListPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [search, setSearch] = useState(searchParams.get('search') || '');
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [relationshipCounts, setRelationshipCounts] = useState({ client: 0, partner: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const queryString = searchParams.toString();

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(new URLSearchParams(queryString).entries());
        setLoading(true);
        setError('');

        getClients({ ...params, per_page: 20 }, { signal: controller.signal })
            .then((response) => {
                const data = response?.data || {};
                setItems(data.items || []);
                setMeta(data.meta || { current_page: 1, last_page: 1, total: 0 });
                setRelationshipCounts(data.relationship_counts || { client: 0, partner: 0 });
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setError(requestError?.response?.data?.message || 'Clients and partners are temporarily unavailable.');
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });

        return () => controller.abort();
    }, [queryString]);

    useEffect(() => {
        setSearch(searchParams.get('search') || '');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [queryString]);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = 'Clients & Partners';
        return () => { document.title = previousTitle; };
    }, []);

    const updateQuery = (key, value) => {
        const next = new URLSearchParams(searchParams);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete('page');
        setSearchParams(next);
    };

    const submitSearch = (event) => {
        event.preventDefault();
        updateQuery('search', search.trim());
    };

    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        if (page > 1) next.set('page', String(page));
        else next.delete('page');
        setSearchParams(next);
    };

    const showRelationshipFilters = relationshipCounts.client > 0 && relationshipCounts.partner > 0;

    return (
        <div className="bs-clients-page">
            <header className="bs-clients-hero">
                <div className="bs-shell bs-clients-hero__content">
                    <p className="bs-kicker"><Handshake size={16} /> Trusted relationships</p>
                    <h1>Clients & Partners</h1>
                    <p>Meet the organizations and business partners who trust our products, services and project delivery.</p>
                    <form className="bs-clients-search" onSubmit={submitSearch}>
                        <Search size={18} />
                        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or industry..." aria-label="Search clients and partners" />
                        <button type="submit">Search</button>
                    </form>
                </div>
            </header>

            <main className="bs-shell bs-clients-main" aria-live="polite">
                <div className="bs-clients-toolbar">
                    {showRelationshipFilters ? <div className="bs-client-filters" aria-label="Relationship filter">
                        {relationshipOptions.map((option) => <button type="button" className={(searchParams.get('relationship') || '') === option.value ? 'is-active' : ''} onClick={() => updateQuery('relationship', option.value)} key={option.value || 'all'}>{option.label}</button>)}
                    </div> : <div />}
                    <span>{loading ? 'Loading…' : `${meta.total || 0} ${Number(meta.total) === 1 ? 'organization' : 'organizations'}`}</span>
                </div>

                {loading ? <div className="bs-clients-grid">{Array.from({ length: 10 }, (_, index) => <div className="bs-client-card is-loading" key={index} />)}</div> : null}
                {!loading && error ? <div className="bs-empty-state"><Handshake size={38} /><h2>Unable to load clients</h2><p>{error}</p></div> : null}
                {!loading && !error && !items.length ? <div className="bs-empty-state"><Search size={38} /><h2>No organizations found</h2><p>Try another search or relationship filter.</p><button type="button" onClick={() => { setSearch(''); setSearchParams({}); }}>View all clients</button></div> : null}
                {!loading && !error && items.length ? <section className="bs-clients-grid" aria-label="Clients and partners list">{items.map((client) => <ClientLogoCard client={client} logoHeight={72} showDescription key={client.id} />)}</section> : null}

                {!loading && Number(meta.last_page || 1) > 1 ? <nav className="bs-pagination" aria-label="Client pages"><button type="button" disabled={meta.current_page <= 1} onClick={() => goToPage(meta.current_page - 1)}>Previous</button>{pageNumbers(Number(meta.current_page), Number(meta.last_page)).map((page, index, pages) => <span key={page}>{index > 0 && page - pages[index - 1] > 1 ? <i>…</i> : null}<button type="button" className={page === meta.current_page ? 'is-active' : ''} onClick={() => goToPage(page)}>{page}</button></span>)}<button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => goToPage(meta.current_page + 1)}>Next</button></nav> : null}
            </main>
        </div>
    );
}
