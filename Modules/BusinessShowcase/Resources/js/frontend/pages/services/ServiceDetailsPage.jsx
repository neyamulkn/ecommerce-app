import DOMPurify from 'dompurify';
import { ArrowLeft, ArrowRight, Check, ChevronRight, ImageOff, Images, MessageCircle, Phone, Settings2, ShieldCheck, Wrench } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import ProductMediaLightbox from '../../components/ProductMediaLightbox';
import ServiceCard from '../../components/ServiceCard';
import { getService } from '../../services/businessShowcaseServiceCatalogService';

const absoluteUrl = (value) => {
    if (!value) return '';
    try { return new URL(value, window.location.origin).href; } catch { return value; }
};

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

function ServiceDetailsSkeleton() {
    return <main className="bs-service-details-skeleton bs-shell"><div><span /><span /><span /></div><div /></main>;
}

export default function ServiceDetailsPage() {
    const { slug } = useParams();
    const bootstrappedSettings = globalThis.__FRONTEND_SETTINGS__?.data || globalThis.__FRONTEND_SETTINGS__ || {};
    const contactNumber = bootstrappedSettings?.site_settings?.phone || bootstrappedSettings?.site_settings?.whatsapp_number || '';
    const contactHref = contactNumber ? `tel:${String(contactNumber).replace(/[^+\d]/g, '')}` : '';
    const [service, setService] = useState(null);
    const [related, setRelated] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [lightboxIndex, setLightboxIndex] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        setLightboxIndex(null);

        getService(slug, { signal: controller.signal })
            .then((response) => {
                const data = response?.data || {};
                setService(data.service || null);
                setRelated(data.related_services || []);
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setError(requestError?.response?.status === 404 ? 'This service is not available.' : requestError?.response?.data?.message || 'Service details are temporarily unavailable.');
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });

        return () => controller.abort();
    }, [slug]);

    useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [slug]);

    useEffect(() => {
        if (!service) return undefined;
        const previousTitle = document.title;
        const changes = [];
        const seo = service.seo || {};
        const title = seo.title || service.title;
        const description = seo.description || service.short_description || '';
        const canonicalUrl = absoluteUrl(seo.canonical_url || window.location.href);
        const image = absoluteUrl(seo.og_image || service.featured_image);
        document.title = title;
        applyHeadMeta('meta[name="description"]', 'name', 'description', description, changes);
        applyHeadMeta('meta[property="og:type"]', 'property', 'og:type', 'website', changes);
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
    }, [service]);

    const gallery = useMemo(() => {
        const images = [
            service?.featured_image ? { id: 'featured', url: service.featured_image, alt_text: service.title } : null,
            ...(service?.gallery || []),
        ].filter(Boolean);
        return images.filter((image, index) => images.findIndex((item) => item.url === image.url) === index);
    }, [service]);

    const lightboxItems = useMemo(() => gallery.map((image) => ({
        id: `service-${image.id}-${image.url}`,
        type: 'image',
        url: image.url,
        thumbUrl: image.thumb_url,
        alt: image.alt_text,
        title: service?.title || 'Service image',
    })), [gallery, service]);

    if (loading) return <ServiceDetailsSkeleton />;
    if (error || !service) return <main className="bs-shell bs-details-error"><ImageOff size={44} /><h1>Service not found</h1><p>{error || 'This service is not available.'}</p><Link to="/services"><ArrowLeft size={17} /> Back to services</Link></main>;

    return (
        <div className="bs-service-details-page">
            <div className="bs-details-topline"><nav className="bs-shell bs-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><ChevronRight size={14} /><Link to="/services">Services</Link><ChevronRight size={14} /><span>{service.title}</span></nav></div>

            <main className="bs-shell">
                <section className="bs-service-detail-hero">
                    <div className="bs-service-detail-hero__content"><p className="bs-kicker"><Settings2 size={16} /> Professional service</p><h1>{service.title}</h1>{service.short_description ? <p>{service.short_description}</p> : null}<div className="bs-service-detail-actions">{service.whatsapp_url ? <a href={service.whatsapp_url} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} /> Contact Now</a> : <Link to="/contact">Contact Now <ArrowRight size={17} /></Link>}<a href="#service-overview">See service details <ChevronRight size={17} /></a></div><div className="bs-service-detail-assurances"><span><Check size={16} /> Direct company consultation</span><span><ShieldCheck size={16} /> Solution tailored to your needs</span></div></div>
                    <div className="bs-service-detail-hero__media">{service.featured_image ? <button type="button" onClick={() => setLightboxIndex(0)} aria-label={`Open large preview of ${service.title}`}><img src={service.featured_image} alt={service.title} />{gallery.length ? <span><Images size={18} /> View images</span> : null}</button> : <div><Wrench size={42} /><span>Professional service support</span></div>}</div>
                </section>

                <section className="bs-service-overview" id="service-overview">
                    <article><p className="bs-kicker">Service overview</p><h2>Practical support from planning to delivery</h2>{service.content ? <div className="bs-rich-content" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(service.content) }} /> : <p className="bs-service-overview__fallback">Contact the company to discuss the scope, site requirements and expected outcome for this service.</p>}</article>
                    <aside><p className="bs-kicker">What to expect</p><ul><li><span><Check size={16} /></span><div><strong>Requirement review</strong><small>Your capacity, site and operating conditions are considered first.</small></div></li><li><span><Check size={16} /></span><div><strong>Clear recommendation</strong><small>Receive a practical solution aligned with the actual business need.</small></div></li><li><span><Check size={16} /></span><div><strong>Direct coordination</strong><small>Discuss delivery, installation and support directly with the company.</small></div></li></ul></aside>
                </section>

                {gallery.length > 1 ? <section className="bs-service-gallery"><div className="bs-section-heading"><div><p className="bs-kicker">Service in action</p><h2>Gallery</h2><p>View examples and supporting images for this service.</p></div></div><div>{gallery.map((image, index) => <button type="button" key={`${image.id}-${image.url}`} onClick={() => setLightboxIndex(index)} aria-label={`Open gallery image ${index + 1}`}><img src={image.thumb_url || image.url} alt={image.alt_text || service.title} loading="lazy" /><span><Images size={17} /> View</span></button>)}</div></section> : null}

                <section className="bs-service-contact"><div><p className="bs-kicker">Talk to a specialist</p><h2>Get the right service for your operation</h2><p>Share your goals and site requirements to receive a practical recommendation.</p></div><div className="bs-service-contact__actions">{contactHref ? <a href={contactHref}><Phone size={19} /> {contactNumber}</a> : null}{service.whatsapp_url ? <a href={service.whatsapp_url} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} /> Contact Now</a> : <Link to="/contact">Contact Now <ArrowRight size={17} /></Link>}</div></section>

                {related.length ? <section className="bs-related-services"><div className="bs-section-heading"><div><p className="bs-kicker">More ways we can help</p><h2>Related services</h2><p>Explore other support available for commercial operations.</p></div><Link to="/services">View all services <ChevronRight size={16} /></Link></div><div className="bs-service-grid">{related.map((item, index) => <ServiceCard key={item.id} service={item} index={index} compact />)}</div></section> : null}
            </main>

            {lightboxIndex !== null && lightboxItems.length ? <ProductMediaLightbox items={lightboxItems} activeIndex={lightboxIndex} onSelect={setLightboxIndex} onClose={() => setLightboxIndex(null)} /> : null}
        </div>
    );
}
