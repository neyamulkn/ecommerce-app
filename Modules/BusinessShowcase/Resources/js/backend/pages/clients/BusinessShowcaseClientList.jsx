import BusinessShowcaseEntryList from "../../components/BusinessShowcaseEntryList";

const renderClientDetails = (client) => (
    <div>
        <div className="line-clamp-1">{client.website_url || client.short_description || "—"}</div>
        <div className="mt-1 text-xs capitalize">{client.extra_data?.relationship_type || client.extra_data?.relationship || "Client"}</div>
    </div>
);

export default function BusinessShowcaseClientList() {
    return (
        <BusinessShowcaseEntryList
            type="clients"
            singular="Client / Partner"
            title="Clients / Partners"
            help="Manage client and partner logos for trust sections."
            imageClassName="object-contain p-1"
            renderDetails={renderClientDetails}
        />
    );
}
