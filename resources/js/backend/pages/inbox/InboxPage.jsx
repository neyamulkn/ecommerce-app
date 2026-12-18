import InboxWorkspace from "./components/InboxWorkspace";

/** Customer Enquiries: contact form and product enquiries. Conversations and Support Tickets have their own menus. */
export default function InboxPage() {
    return (
        <InboxWorkspace
            lockedSource="enquiries"
            queueProps={{ searchPlaceholder: "Search enquiries", emptyLabel: "No customer enquiries yet." }}
        />
    );
}