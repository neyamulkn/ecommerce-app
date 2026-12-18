import InboxReplyComposer from "@backend/components/inbox/InboxReplyComposer";

export default function SupportTicketReplyComposer(props) {
    return <InboxReplyComposer {...props} supportsAttachments supportsInternal />;
}