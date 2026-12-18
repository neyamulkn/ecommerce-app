import DOMPurify from 'dompurify';
import { ArrowLeft, ArrowRight, CalendarCheck, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ImageOff, Images } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatDateTime } from '@frontend/utils/frontendDateTimeFormat';

import ProductMediaLightbox from '../../components/ProductMediaLightbox';
import ProjectCard from '../../components/ProjectCard';
import { getProject } from '../../services/businessShowcaseProjectService';

const absoluteUrl = (value) => {
    if (!value) return '';
    try { return new URL(value, window.location.origin).href; } catch { return value; }
};

const formatDate = (date) => {
    if (!date) return '';
    return formatDateTime(date, 'd F Y', 'date');
};

function WhatsAppIcon({ size = 20 }) {
    return <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3.2a12.72 12.72 0 0 0-10.9 19.3L3.2 28.8l6.48-1.88A12.72 12.72 0 1 0 16.02 3.2Zm0 23.1a10.4 10.4 0 0 1-5.3-1.45l-.38-.22-3.84 1.12 1.13-3.74-.25-.39a10.4 10.4 0 1 1 8.64 4.68Zm5.7-7.8c-.31-.16-1.82-.9-2.1-1-.28-.1-.48-.16-.68.16-.2.3-.78.99-.96 1.19-.18.2-.35.22-.66.07a8.53 8.53 0 0 1-2.52-1.55 9.45 9.45 0 0 1-1.75-2.18c-.18-.3 0-.46.14-.6.14-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.16-.68-1.64-.93-2.24-.24-.58-.49-.5-.68-.5h-.58c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.87 1.22 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.27.49 1.7.63.72.23 1.38.2 1.9.12.58-.09 1.82-.74 2.08-1.46.26-.72.26-1.34.18-1.46-.08-.13-.28-.2-.58-.36Z" /></svg>;
}

const applyHeadMeta = (selector, attribute, key, content, changes) => {
    if (!content) return;
    let element = document.head.querySelector(selector);
    const created = !element;
    if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
    }
    changes.push({ element, created, previous: element.getAttribute('content') });
    element.setAttribute('content', content);
};

function ProjectDetailsSkeleton() {
    return <main className="bs-project-details-skeleton"><div /><section className="bs-shell"><span /><span /><span /></section></main>;
}

export default function ProjectDetailsPage() {
    const { slug } = useParams();
    const [project, setProject] = useState(null);
    const [related, setRelated] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [lightboxIndex, setLightboxIndex] = useState(null);
    const [galleryIndex, setGalleryIndex] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        setLightboxIndex(null);
        setGalleryIndex(0);

        getProject(slug, { signal: controller.signal })
            .then((response) => {
                const data = response?.data || {};
                setProject(data.project || null);
                setRelated(data.related_projects || []);
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setError(requestError?.response?.status === 404 ? 'This project is not available.' : requestError?.response?.data?.message || 'Project details are temporarily unavailable.');
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });

        return () => controller.abort();
    }, [slug]);

    useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [slug]);

    useEffect(() => {
        if (!project) return undefined;
        const previousTitle = document.title;
        const changes = [];
        const seo = project.seo || {};
        const title = seo.title || project.title;
        const description = seo.description || project.short_description || '';
        const canonicalUrl = absoluteUrl(seo.canonical_url || window.location.href);
        const image = absoluteUrl(seo.og_image || project.featured_image);
        document.title = title;
        applyHeadMeta('meta[name="description"]', 'name', 'description', description, changes);
        applyHeadMeta('meta[property="og:type"]', 'property', 'og:type', 'article', changes);
        applyHeadMeta('meta[property="og:title"]', 'property', 'og:title', title, changes);
        applyHeadMeta('meta[property="og:description"]', 'property', 'og:description', description, changes);
        applyHeadMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl, changes);
        applyHeadMeta('meta[property="og:image"]', 'property', 'og:image', image, changes);
        let canonical = document.head.querySelector('link[rel="canonical"]');
        const canonicalCreated = !canonical;
        if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
        const previousCanonical = canonical.getAttribute('href');
        canonical.href = canonicalUrl;

        return () => {
            document.title = previousTitle;
            changes.reverse().forEach(({ element, created, previous }) => {
                if (created) element.remove();
                else if (previous === null) element.removeAttribute('content');
                else element.setAttribute('content', previous);
            });
            if (canonicalCreated) canonical.remove();
            else if (previousCanonical === null) canonical.removeAttribute('href');
            else canonical.setAttribute('href', previousCanonical);
        };
    }, [project]);

    const gallery = useMemo(() => {
        const images = [
            project?.featured_image ? { id: 'featured', url: project.featured_image, alt_text: project.title } : null,
            ...(project?.gallery || []),
        ].filter(Boolean);
        return images.filter((image, index) => images.findIndex((item) => item.url === image.url) === index);
    }, [project]);

    const lightboxItems = useMemo(() => gallery.map((image) => ({
        id: `project-${image.id}-${image.url}`,
        type: 'image',
        url: image.url,
        thumbUrl: image.thumb_url,
        alt: image.alt_text,
        title: project?.title || 'Project image',
    })), [gallery, project]);

    if (loading) return <ProjectDetailsSkeleton />;
    if (error || !project) return <main className="bs-shell bs-details-error"><ImageOff size={44} /><h1>Project not found</h1><p>{error || 'This project is not available.'}</p><Link to="/projects"><ArrowLeft size={17} /> Back to projects</Link></main>;

    return (
        <div className="bs-project-details-page">
            <div className="bs-details-topline"><nav className="bs-shell bs-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={14} /><Link to="/projects">Projects</Link><ChevronRight size={14} /><span>{project.title}</span></nav></div>

            <header className={`bs-project-detail-hero${project.featured_image ? ' has-image' : ''}`} style={project.featured_image ? { backgroundImage: `linear-gradient(90deg, rgba(4, 19, 43, .93), rgba(4, 19, 43, .45)), url("${project.featured_image.replace(/"/g, '%22')}")` } : undefined}>
                <div className="bs-shell"><p className="bs-kicker">Project showcase</p><h1>{project.title}</h1>{project.short_description ? <p>{project.short_description}</p> : null}<div className="bs-project-detail-hero__meta">{project.started_at ? <span><CalendarDays size={17} /><small>Started</small><strong>{formatDate(project.started_at)}</strong></span> : null}{project.completed_at ? <span><CalendarCheck size={17} /><small>Completed</small><strong>{formatDate(project.completed_at)}</strong></span> : null}<span><CheckCircle2 size={17} /><small>Status</small><strong>{project.completed_at ? 'Completed' : 'In progress'}</strong></span></div></div>
            </header>

            <main className="bs-shell">
                <section className={`bs-project-overview${project.content && gallery.length ? '' : ' is-single-column'}`}>
                    {project.content ? <article><p className="bs-kicker">Project overview</p><h2>The work behind the result</h2><div className="bs-rich-content" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(project.content) }} /></article> : null}
                    {gallery.length ? <aside className="bs-project-gallery-preview"><div className="bs-project-gallery-preview__stage"><button type="button" onClick={() => setLightboxIndex(galleryIndex)} aria-label={`Open ${project.title} gallery`}><img src={gallery[galleryIndex]?.url} alt={gallery[galleryIndex]?.alt_text || project.title} /><span><Images size={19} /> View gallery ({galleryIndex + 1}/{gallery.length})</span></button>{gallery.length > 1 ? <><button type="button" className="is-previous" onClick={() => setGalleryIndex((current) => (current - 1 + gallery.length) % gallery.length)} aria-label="Previous project photo"><ChevronLeft size={22} /></button><button type="button" className="is-next" onClick={() => setGalleryIndex((current) => (current + 1) % gallery.length)} aria-label="Next project photo"><ChevronRight size={22} /></button></> : null}</div>{gallery.length > 1 ? <div>{gallery.map((image, index) => <button type="button" className={index === galleryIndex ? 'is-active' : ''} key={`${image.id}-${image.url}`} onClick={() => setGalleryIndex(index)} aria-label={`Show gallery image ${index + 1}`}><img src={image.thumb_url || image.url} alt={image.alt_text || project.title} /></button>)}</div> : null}</aside> : null}
                </section>

                <section className="bs-project-cta"><div><p className="bs-kicker">Planning something similar?</p><h2>Let’s discuss your project requirements</h2><p>Talk directly with the company about capacity, site conditions, equipment and installation needs.</p></div>{project.whatsapp_url ? <a href={project.whatsapp_url} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={20} /> Contact Now</a> : <Link to="/contact">Contact Now <ArrowRight size={17} /></Link>}</section>

                {related.length ? <section className="bs-related-projects"><div className="bs-section-heading"><div><p className="bs-kicker">More completed work</p><h2>Related projects</h2><p>Explore more solutions delivered for real business environments.</p></div><Link to="/projects">View all projects <ChevronRight size={16} /></Link></div><div className="bs-project-grid">{related.map((item) => <ProjectCard key={item.id} project={item} compact />)}</div></section> : null}
            </main>

            {lightboxIndex !== null ? <ProductMediaLightbox items={lightboxItems} activeIndex={lightboxIndex} onSelect={setLightboxIndex} onClose={() => setLightboxIndex(null)} /> : null}
        </div>
    );
}
