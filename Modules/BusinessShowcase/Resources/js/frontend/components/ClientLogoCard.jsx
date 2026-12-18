import { Building2, ExternalLink } from 'lucide-react';

export default function ClientLogoCard({ client, logoHeight = 64, showDescription = false, showName = true }) {
    const content = (
        <>
            <span className="bs-client-logo" style={{ '--bs-client-logo-height': `${logoHeight}px` }}>
                {client.logo ? <img src={client.logo} alt={`${client.name} logo`} loading="lazy" /> : <span className="bs-client-logo-placeholder" aria-label="Logo unavailable"><Building2 size={26} aria-hidden="true" /></span>}
            </span>
            {showName ? <strong>{client.name}</strong> : null}
            {showDescription && client.description ? <small>{client.description}</small> : null}
            {client.website_url ? <ExternalLink className="bs-client-link-icon" size={15} aria-hidden="true" /> : null}
        </>
    );

    return client.website_url ? (
        <a
            className="bs-client-card"
            href={client.website_url}
            aria-label={`Visit ${client.name} website`}
        >
            {content}
        </a>
    ) : <article className="bs-client-card">{content}</article>;
}
