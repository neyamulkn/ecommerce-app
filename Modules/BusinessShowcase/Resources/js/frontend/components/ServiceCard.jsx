import { ArrowUpRight, ClipboardCheck, ClipboardList, Clock3, Factory, Headphones, ImageOff, PackageCheck, PanelsTopLeft, Presentation, SearchCheck, Snowflake, ThermometerSnowflake, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';

const industryIcons = {
    consultation: SearchCheck,
    design: PanelsTopLeft,
    equipment: ClipboardList,
    manufacturing: Factory,
    installation: Wrench,
    commissioning: Clock3,
    training: Presentation,
    support: Headphones,
};
const fallbackIndustryIcons = Object.values(industryIcons);
const lines = (value) => String(value || '').split(/\r?\n|;/).map((item) => item.trim()).filter(Boolean);

export default function ServiceCard({ service, index = 0, compact = false, showDescription = true, showNumber = true, variant = 'classic' }) {
    if (variant === 'industry') {
        const details = service.extra_data || {};
        const IndustryIcon = industryIcons[details.industry_icon] || fallbackIndustryIcons[index % fallbackIndustryIcons.length] || ClipboardCheck;
        const activities = lines(details.key_activities || service.short_description);
        const deliverables = lines(details.deliverables);

        return (
            <article className="bs-service-card bs-service-card--industry">
                {showNumber ? <span className="bs-service-card__industry-number">{index + 1}</span> : null}
                <div className="bs-service-card__industry-heading">
                    <h2><Link to={service.href}>{service.title}</Link></h2>
                    <IndustryIcon aria-hidden="true" />
                </div>
                <Link className="bs-service-card__industry-media" to={service.href} aria-label={`Learn more about ${service.title}`}>
                    {service.featured_image ? <img src={service.featured_image} alt={service.title} loading="lazy" /> : <span><ImageOff size={25} /><small>Image unavailable</small></span>}
                </Link>
                {showDescription ? <div className="bs-service-card__industry-details">
                    {activities.length ? <section><strong>Key Activities</strong><ul>{activities.map((activity) => <li key={activity}>{activity}</li>)}</ul></section> : null}
                    {deliverables.length ? <section><strong>Deliverables</strong><ul>{deliverables.map((deliverable) => <li key={deliverable}>{deliverable}</li>)}</ul></section> : null}
                </div> : null}
            </article>
        );
    }

    if (variant === 'solution') {
        const details = service.extra_data || {};
        const functionText = details.function || service.short_description;

        return (
            <article className="bs-service-card bs-service-card--solution">
                <div className="bs-service-card__solution-content">
                    <div className="bs-service-card__solution-heading">
                        {showNumber ? <span>{index + 1}</span> : null}
                        <h2><Link to={service.href}>{service.title}</Link></h2>
                    </div>
                    {showDescription ? <div className="bs-service-card__solution-details">
                        {details.temperature ? <div><ThermometerSnowflake aria-hidden="true" /><p><strong>Temperature</strong><span>{details.temperature}</span></p></div> : null}
                        {functionText ? <div><Snowflake aria-hidden="true" /><p><strong>Function</strong><span>{functionText}</span></p></div> : null}
                        {details.suitable_for ? <div><PackageCheck aria-hidden="true" /><p><strong>Suitable For</strong><span>{details.suitable_for}</span></p></div> : null}
                    </div> : null}
                </div>
                <Link className="bs-service-card__solution-media" to={service.href} aria-label={`Learn more about ${service.title}`}>
                    {service.featured_image ? <img src={service.featured_image} alt={service.title} loading="lazy" /> : <span><ImageOff size={27} /><small>Image unavailable</small></span>}
                </Link>
            </article>
        );
    }

    return (
        <article className={`bs-service-card${compact ? ' is-compact' : ''}`}>
            <Link className="bs-service-card__media" to={service.href} aria-label={`Learn more about ${service.title}`}>
                {service.featured_image
                    ? <img src={service.featured_image} alt={service.title} loading="lazy" />
                    : <span><ImageOff size={27} /> Service image unavailable</span>}
                {showNumber ? <small>{String(index + 1).padStart(2, '0')}</small> : null}
            </Link>
            <div className="bs-service-card__body">
                {service.is_featured ? <p className="bs-kicker">Featured service</p> : <p className="bs-kicker">Professional service</p>}
                <h2><Link to={service.href}>{service.title}</Link></h2>
                {showDescription && service.short_description ? <p>{service.short_description}</p> : null}
                <Link className="bs-service-card__link" to={service.href}>Explore service <ArrowUpRight size={16} /></Link>
            </div>
        </article>
    );
}
