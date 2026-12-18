import BusinessShowcaseEntryForm from "../../components/BusinessShowcaseEntryForm";

export default function BusinessShowcaseProjectForm() {
    return (
        <BusinessShowcaseEntryForm
            type="projects"
            singular="Project"
            description="Showcase completed or ongoing portfolio work."
            imageLabel="Project Cover"
            showTimeline
        />
    );
}
