import { ArrowUpRight, CalendarDays, ImageOff } from 'lucide-react';
import { Link } from 'react-router-dom';

const formatYear = (date) => {
    if (!date) return '';

    const parsed = new Date(`${date}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? '' : String(parsed.getFullYear());
};

export default function ProjectCard({ project, compact = false, showDescription = true, showDate = true }) {
    const year = formatYear(project.completed_at || project.started_at);

    return (
        <article className={`bs-project-card${compact ? ' is-compact' : ''}`}>
            <Link className="bs-project-card__media" to={project.href} aria-label={`View ${project.title}`}>
                {project.featured_image
                    ? <img src={project.featured_image} alt={project.title} loading="lazy" />
                    : <span><ImageOff size={28} /> Project image unavailable</span>}
                {project.is_featured ? <small>Featured Project</small> : null}
            </Link>
            <div className="bs-project-card__body">
                {showDate && year ? <p className="bs-project-card__date"><CalendarDays size={14} /> Completed {year}</p> : null}
                <h2><Link to={project.href}>{project.title}</Link></h2>
                {showDescription && project.short_description ? <p>{project.short_description}</p> : null}
                <Link className="bs-project-card__link" to={project.href}>View Project <ArrowUpRight size={16} /></Link>
            </div>
        </article>
    );
}
