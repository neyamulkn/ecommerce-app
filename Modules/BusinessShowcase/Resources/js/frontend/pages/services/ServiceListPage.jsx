import { ArrowRight, Search, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import ServiceCard from '../../components/ServiceCard';
import { getServices } from '../../services/businessShowcaseServiceCatalogService';

const pageNumbers = (current, last) => [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page >= 1 && page <= last)
    .sort((left, right) => left - right);

function ServiceGridSkeleton() {
    return <div className="bs-service-grid">{Array.from({ length: 6 }, (_, index) => <div className="bs-service-skeleton" key={index}><span /><div><i /><i /><i /></div></div>)}</div>;
}

export default function ServiceListPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const queryString = searchParams.toString();

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(new URLSearchParams(queryString).entries());
        setLoading(true);
        setError('');

        getServices({ ...params, per_page: 12 }, { signal: controller.signal })
            .then((response) => {
                const data = response?.data || {};
                setItems(data.items || []);
                setMeta(data.meta || { current_page: 1, last_page: 1, total: 0 });
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setError(requestError?.response?.data?.message || 'Services are temporarily unavailable.');
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });

        return () => controller.abort();
    }, [queryString]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [queryString]);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = 'Our Services';
        return () => { document.title = previousTitle; };
    }, []);

    const clearSearch = () => {
        setSearchParams({});
    };

    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        if (page > 1) next.set('page', String(page));
        else next.delete('page');
        setSearchParams(next);
    };

    return (
        <div className="bs-services-page">
            <main className="bs-shell bs-services-main" aria-live="polite">
                <div className="bs-services-heading"><div><p className="bs-kicker">What we do</p><h2>Professional services, delivered locally</h2><p>Choose a service to understand what is included and start a direct conversation with the company.</p></div><span>{loading ? 'Loading…' : `${meta.total || 0} ${Number(meta.total) === 1 ? 'service' : 'services'}`}</span></div>

                {loading ? <ServiceGridSkeleton /> : null}
                {!loading && error ? <div className="bs-empty-state"><Settings2 size={38} /><h2>Unable to load services</h2><p>{error}</p></div> : null}
                {!loading && !error && !items.length ? <div className="bs-empty-state"><Search size={38} /><h2>No services found</h2><p>No published services are available right now.</p>{searchParams.get('search') ? <button type="button" onClick={clearSearch}>View all services</button> : null}</div> : null}
                {!loading && !error && items.length ? <section className="bs-service-grid" aria-label="Service list">{items.map((service, index) => <ServiceCard key={service.id} service={service} index={((Number(meta.current_page) || 1) - 1) * 12 + index} />)}</section> : null}

                {!loading && Number(meta.last_page || 1) > 1 ? <nav className="bs-pagination" aria-label="Service pages"><button type="button" disabled={meta.current_page <= 1} onClick={() => goToPage(meta.current_page - 1)}>Previous</button>{pageNumbers(Number(meta.current_page), Number(meta.last_page)).map((page, index, pages) => <span key={page}>{index > 0 && page - pages[index - 1] > 1 ? <i>…</i> : null}<button type="button" className={page === meta.current_page ? 'is-active' : ''} onClick={() => goToPage(page)}>{page}</button></span>)}<button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => goToPage(meta.current_page + 1)}>Next</button></nav> : null}

                <section className="bs-services-footer-cta"><div><p className="bs-kicker">Not sure where to start?</p><h2>Tell us what your operation needs</h2><p>Share your capacity, temperature and site requirements. The company can recommend the right service and equipment approach.</p></div><Link to="/contact">Contact Now <ArrowRight size={17} /></Link></section>
            </main>
        </div>
    );
}
