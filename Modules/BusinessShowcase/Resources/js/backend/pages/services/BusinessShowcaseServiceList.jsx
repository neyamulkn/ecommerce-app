import { ExternalLink } from "lucide-react";

import BusinessShowcaseEntryList from "../../components/BusinessShowcaseEntryList";

const renderServiceTitle = (service) => (
    <a
        href={`/services/${encodeURIComponent(service.slug)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-cPrimary700 hover:underline dark:text-cPrimary400"
        title="View public service page"
    >
        {service.title}
        <ExternalLink size={12} aria-hidden="true" />
    </a>
);

const renderServiceDetails = (service) => (
    <div className="line-clamp-2">{service.short_description || service.website_url || "—"}</div>
);

export default function BusinessShowcaseServiceList() {
    return (
        <BusinessShowcaseEntryList
            type="services"
            singular="Service"
            title="Services"
            help="Manage the services offered by this business."
            renderTitle={renderServiceTitle}
            renderDetails={renderServiceDetails}
        />
    );
}
