import BusinessShowcaseEntryForm from "../../components/BusinessShowcaseEntryForm";

const renderRelationshipField = ({ form, set, inputClass }) => (
    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
        Relationship
        <select
            className={inputClass}
            value={(form.extra_data?.relationship || form.extra_data?.relationship_type || "client").toLowerCase()}
            onChange={(event) => {
                const extraData = { ...(form.extra_data || {}) };
                delete extraData.relationship;
                set("extra_data", { ...extraData, relationship_type: event.target.value });
            }}
        >
            <option value="client">Client</option>
            <option value="partner">Partner</option>
        </select>
    </label>
);

export default function BusinessShowcaseClientForm() {
    return (
        <BusinessShowcaseEntryForm
            type="clients"
            singular="Client / Partner"
            description="Add a client or partner logo for trust sections."
            imageLabel="Logo"
            nameLabel="Client / Partner Name"
            mediaSectionTitle="Logo & Link"
            showFullContent={false}
            showGallery={false}
            renderAdditionalMediaFields={renderRelationshipField}
        />
    );
}
