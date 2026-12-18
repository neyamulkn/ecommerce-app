import { Mail, MessageCircle, Phone, UserRound } from "lucide-react";

export function followUpContact(followUp = {}) {
    const related = followUp.related || {};
    const contact = followUp.contact || related.contact || related;
    const type = String(followUp.related_type || "").toLowerCase();
    const entity = related.entity || followUp.related_entity || (type.includes("lead") ? "lead" : type.includes("customer") ? "customer" : "");

    return {
        entity,
        name: related.name || related.label || related.company_name || "",
        code: related.lead_code || related.customer_code || "",
        company: related.company_name || related.secondary || "",
        phone: String(contact.phone || "").trim(),
        whatsapp: String(contact.whatsapp_number || "").trim(),
        email: String(contact.email || "").trim(),
    };
}

// A number with a country code is usually reachable on WhatsApp even when no separate one was saved.
export function whatsappNumberFor({ whatsapp, phone }) {
    return whatsapp || (String(phone || "").startsWith("+") ? phone : null);
}

export function contactHref(kind, value) {
    if (!value) return null;
    if (kind === "whatsapp") {
        const digits = String(value).replace(/\D/g, "");
        return digits ? `https://wa.me/${digits}` : null;
    }

    return kind === "phone" ? `tel:${String(value).replace(/[^+\d]/g, "")}` : `mailto:${encodeURIComponent(value)}`;
}

export function FollowUpContactLink({ kind, value, compact = false }) {
    const href = contactHref(kind, value);
    if (!href) return null;
    const phone = kind === "phone";
    const whatsapp = kind === "whatsapp";
    const Icon = whatsapp ? MessageCircle : phone ? Phone : Mail;
    const label = whatsapp ? "WhatsApp" : phone ? "Call" : "Email";

    return (
        <a href={href} title={`${label} ${value}`} target={whatsapp ? "_blank" : undefined} rel={whatsapp ? "noopener noreferrer" : undefined} className={`inline-flex max-w-full items-center gap-2 text-sky-700 hover:underline dark:text-sky-300 ${compact ? "text-xs" : "text-sm"}`}>
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className={compact ? "truncate" : "break-all"}>{whatsapp ? "WhatsApp" : value}</span>
        </a>
    );
}

export default function FollowUpContactCard({ followUp, showPurpose = false, showAssignee = false, compact = false, horizontal = false }) {
    if (!followUp) return null;
    const contact = followUpContact(followUp);
    const assignedName = followUp.assigned_staff?.name || followUp.assignedStaff?.name;
    const entityLabel = contact.entity === "lead" ? "Lead" : contact.entity === "customer" ? "Customer" : "Contact";
    const showCompany = contact.company && contact.company.toLowerCase() !== contact.name.toLowerCase();
    const secondary = [contact.code !== contact.name ? contact.code : "", showCompany ? contact.company : ""].filter(Boolean).join(" · ");

    return (
        <section aria-label="Follow-up contact" className={`${horizontal ? "grid grid-cols-1 items-start gap-x-5 gap-y-2 sm:grid-cols-2" : "space-y-3"} rounded-lg border common-border-color bg-slate-50 p-3 text-sm dark:bg-cDarkGray`}>
            {contact.name || contact.code ? (
                <div className="flex items-start gap-2">
                    <UserRound className="mt-0.5 size-4 shrink-0 text-sky-600" aria-hidden="true" />
                    <div className="min-w-0">
                        {horizontal ? (
                            <>
                                <p className="break-words font-medium text-foreground">{contact.name || contact.code} <span className="ml-1 text-xs font-normal text-muted-foreground">({entityLabel})</span></p>
                                {secondary ? <p className="mt-1 break-words text-xs text-muted-foreground">{secondary}</p> : null}
                            </>
                        ) : (
                            <>
                                <p className="text-xs text-muted-foreground">{entityLabel}</p>
                                <p className="break-words font-medium text-foreground">{contact.name || contact.code}</p>
                                {contact.code && contact.code !== contact.name ? <p className="text-xs text-muted-foreground">{contact.code}</p> : null}
                                {showCompany ? <p className="break-words text-xs text-muted-foreground">{contact.company}</p> : null}
                            </>
                        )}
                    </div>
                </div>
            ) : null}
            {showAssignee ? <div className="text-xs text-muted-foreground">Assigned to <span className="font-medium text-foreground">{assignedName || "Unassigned"}</span></div> : null}
            <div className={`flex min-w-0 flex-col items-start ${horizontal ? "gap-1" : "gap-2"}`}>
                <FollowUpContactLink kind="phone" value={contact.phone} />
                <FollowUpContactLink kind="email" value={contact.email} />
                <FollowUpContactLink kind="whatsapp" value={contact.whatsapp} />
                {!contact.phone && !contact.email && !contact.whatsapp ? <p className="text-xs text-muted-foreground">No contact details available.</p> : null}
            </div>
            {showPurpose ? (
                <div className={`border-t common-border-color pt-2 ${horizontal ? "sm:col-span-2" : ""}`}>
                    <p className="text-xs font-medium text-muted-foreground">Purpose</p>
                    <p title={compact ? followUp.description : undefined} className={`mt-1 whitespace-pre-wrap break-words text-foreground ${compact ? "line-clamp-2" : ""}`}>{followUp.description || "No purpose added."}</p>
                </div>
            ) : null}
        </section>
    );
}
