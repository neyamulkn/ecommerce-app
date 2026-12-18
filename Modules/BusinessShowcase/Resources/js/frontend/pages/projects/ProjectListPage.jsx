import { ArrowRight, BriefcaseBusiness, ImageOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatDateTime } from '@frontend/utils/frontendDateTimeFormat';

import ProjectCard from '../../components/ProjectCard';
import { getProjects } from '../../services/businessShowcaseProjectService';

const pageNumbers = (current, last) => [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page >= 1 && page <= last)
    .sort((left, right) => left - right);

const formatDate = (date) => {
    if (!date) return '';
    return formatDateTime(date, 'M Y', 'date');
};

function ProjectGridSkeleton() {
    return <div className="bs-project-grid">{Array.from({ length: 6 }, (_, index) => <div className="bs-project-skeleton" key={index}><span /><div><i /><i /><i /></div></div>)}</div>;
}

export default function ProjectListPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const queryString = searchParams.toString();
    const isFirstPage = Number(meta.current_page || 1) === 1;
    const featuredProject = useMemo(() => isFirstPage
        ? items.find((project) => project.is_featured) || null
        : null, [isFirstPage, items]);
    const gridProjects = useMemo(() => featuredProject
        ? items.filter((project) => project.id !== featuredProject.id)
        : items, [featuredProject, items]);

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(new URLSearchParams(queryString).entries());
        setLoading(true);
        setError('');

        getProjects({ ...params, per_page: 12 }, { signal: controller.signal })
            .then((response) => {
                const data = response?.data || {};
                setItems(data.items || []);
                setMeta(data.meta || { current_page: 1, last_page: 1, total: 0 });
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setError(requestError?.response?.data?.message || 'Projects are temporarily unavailable.');
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [queryString]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [queryString]);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = 'Our Projects';
        return () => { document.title = previousTitle; };
    }, []);

    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        if (page > 1) next.set('page', String(page));
        else next.delete('page');
        setSearchParams(next);
    };

    return (
        <div className="bs-projects-page">
            <main className="bs-shell bs-projects-main" aria-live="polite">
                <div className="bs-projects-toolbar"><div><p className="bs-kicker">Our portfolio</p><h2>{loading ? 'Loading projects' : `${meta.total || 0} ${Number(meta.total) === 1 ? 'project' : 'projects'}`}</h2></div>{searchParams.get('search') ? <button type="button" onClick={() => setSearchParams({})}>Clear search</button> : null}</div>

                {loading ? <ProjectGridSkeleton /> : null}
                {!loading && error ? <div className="bs-empty-state"><BriefcaseBusiness size={38} /><h2>Unable to load projects</h2><p>{error}</p></div> : null}
                {!loading && !error && !items.length ? <div className="bs-empty-state"><ImageOff size={38} /><h2>No projects found</h2><p>No published projects are available right now.</p>{searchParams.get('search') ? <button type="button" onClick={() => setSearchParams({})}>View all projects</button> : null}</div> : null}

                {!loading && !error && featuredProject ? <article className="bs-featured-project">
                    <Link className="bs-featured-project__media" to={featuredProject.href}>{featuredProject.featured_image ? <img src={featuredProject.featured_image} alt={featuredProject.title} /> : <span><ImageOff size={34} /> Project image unavailable</span>}</Link>
                    <div className="bs-featured-project__content"><p className="bs-kicker">Featured project</p><h2><Link to={featuredProject.href}>{featuredProject.title}</Link></h2>{featuredProject.short_description ? <p>{featuredProject.short_description}</p> : null}{featuredProject.completed_at || featuredProject.started_at ? <small>Completed {formatDate(featuredProject.completed_at || featuredProject.started_at)}</small> : null}<Link className="bs-featured-project__link" to={featuredProject.href}>Explore this project <ArrowRight size={17} /></Link></div>
                </article> : null}

                {!loading && !error && gridProjects.length ? <section className="bs-project-grid" aria-label="Project list">{gridProjects.map((project) => <ProjectCard key={project.id} project={project} />)}</section> : null}

                {!loading && Number(meta.last_page || 1) > 1 ? <nav className="bs-pagination" aria-label="Project pages"><button type="button" disabled={meta.current_page <= 1} onClick={() => goToPage(meta.current_page - 1)}>Previous</button>{pageNumbers(Number(meta.current_page), Number(meta.last_page)).map((page, index, pages) => <span key={page}>{index > 0 && page - pages[index - 1] > 1 ? <i>…</i> : null}<button type="button" className={page === meta.current_page ? 'is-active' : ''} onClick={() => goToPage(page)}>{page}</button></span>)}<button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => goToPage(meta.current_page + 1)}>Next</button></nav> : null}
            </main>
        </div>
    );
}
