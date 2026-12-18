import { ExternalLink } from "lucide-react";

import BusinessShowcaseEntryList from "../../components/BusinessShowcaseEntryList";

const renderProjectTitle = (project) => (
    <a
        href={`/projects/${encodeURIComponent(project.slug)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-cPrimary700 hover:underline dark:text-cPrimary400"
        title="View public project page"
    >
        {project.title}
        <ExternalLink size={12} aria-hidden="true" />
    </a>
);

const renderProjectDetails = (project) => (
    <div>
        <div className="line-clamp-2">{project.short_description || project.website_url || "—"}</div>
        {project.started_at || project.completed_at ? (
            <div className="mt-1 text-xs">
                {project.started_at || "—"} → {project.completed_at || "Ongoing"}
            </div>
        ) : null}
    </div>
);

export default function BusinessShowcaseProjectList() {
    return (
        <BusinessShowcaseEntryList
            type="projects"
            singular="Project"
            title="Projects"
            help="Manage portfolio projects and completed work."
            renderTitle={renderProjectTitle}
            renderDetails={renderProjectDetails}
        />
    );
}
