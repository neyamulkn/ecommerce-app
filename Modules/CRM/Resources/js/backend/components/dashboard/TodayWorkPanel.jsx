import { AlertTriangle, CalendarClock, CheckCircle2, CircleSlash2, MessageCircle, Phone, UserRoundPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Skeleton } from "@backend/components/skeletons/skeleton";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { contactHref, followUpContact, whatsappNumberFor } from "../common/FollowUpContactCard";
import { openFollowUpOutcomeModal } from "../common/FollowUpOutcomeModal";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { buildCrmOptions } from "../../utils/crmFormHelpers";

const SECTIONS = [
    { key: "new_leads", title: "New leads to contact", reason: "Contact them first. Fast replies win more sales.", icon: UserRoundPlus, tone: "text-blue-700", href: "/admin/crm/leads?lead_scope=active" },
    { key: "overdue", title: "Overdue follow-ups", reason: "The planned date has passed.", icon: AlertTriangle, tone: "text-red-700", href: "/admin/crm/follow-ups?follow_up_scope=overdue" },
    { key: "today", title: "Follow-ups for today", reason: "Planned for today.", icon: CalendarClock, tone: "text-amber-700", href: "/admin/crm/follow-ups?follow_up_scope=today" },
    { key: "no_next_step", title: "Leads with no next step", reason: "Plan a follow-up so these are not forgotten.", icon: CircleSlash2, tone: "text-slate-600", href: "/admin/crm/leads?lead_scope=active&follow_up_timing=no_follow_up" },
];

export default function TodayWorkPanel() {
    const can = useCan();
    const [sections, setSections] = useState(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setError("");

        try {
            const response = await crmService.todayWork();
            setSections(response.data?.data?.sections || {});
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not load today's work.");
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const updateFollowUp = useCallback(async (followUp) => {
        try {
            const response = await crmService.meta(crmMetaScopes.followUps);
            openFollowUpOutcomeModal({ followUp, options: buildCrmOptions(response.data?.data || {}), onChanged: load });
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Could not open this follow-up. Please try again.");
        }
    }, [load]);

    if (error) {
        return (
            <section role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <p>{error}</p>
                <button type="button" title="Try loading today's work again" className="mt-2 font-medium underline" onClick={load}>Try Again</button>
            </section>
        );
    }

    if (!sections) {
        return <Skeleton className="h-48 w-full rounded-lg" />;
    }

    const available = SECTIONS.filter(({ key }) => sections[key]);
    const shownLeadIds = new Set();
    const withWork = available
        .map((section) => ({ ...section, ...sections[section.key], items: uniqueRows(section.key, sections[section.key].items, shownLeadIds) }))
        .filter((section) => section.items.length > 0);

    if (available.length === 0) {
        return null;
    }

    return (
        <section aria-label="Today's work" className="rounded-lg border common-border-color bg-white p-4 dark:bg-cDarkView">
            <h2 className="text-base font-semibold text-foreground">Today's Work</h2>
            <p className="mt-1 text-sm text-muted-foreground">Start from the top and work down. Finished items leave this list when you update them.</p>

            {withWork.length === 0 ? (
                <div className="mt-4 flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                    <CheckCircle2 className="size-5 shrink-0" />
                    You're all caught up. Nothing needs your attention right now.
                </div>
            ) : (
                <div className="mt-4 space-y-5">
                    {withWork.map((section) => (
                        <WorkSection key={section.key} section={section} canUpdate={can("crm-follow-ups-edit")} onUpdate={updateFollowUp} />
                    ))}
                </div>
            )}
        </section>
    );
}

function uniqueRows(sectionKey, items = [], shownLeadIds) {
    if (sectionKey !== "new_leads" && sectionKey !== "no_next_step") {
        return items;
    }

    const rows = items.filter((lead) => !shownLeadIds.has(lead.id));
    rows.forEach((lead) => shownLeadIds.add(lead.id));

    return rows;
}

function WorkSection({ section, canUpdate, onUpdate }) {
    const { icon: Icon, title, reason, tone, total, items, href, key } = section;
    const isFollowUp = key === "overdue" || key === "today";

    return (
        <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <Icon className={`size-4 shrink-0 ${tone}`} aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-foreground">{title} ({total})</h3>
                </div>
                {total > items.length ? <Link to={href} title={`View all: ${title}`} className="text-xs font-medium text-sky-700 hover:underline">View all</Link> : null}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">{reason}</p>
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border common-border-color">
                {items.map((row) => (isFollowUp
                    ? <FollowUpRow key={row.id} followUp={row} overdue={key === "overdue"} canUpdate={canUpdate} onUpdate={onUpdate} />
                    : <LeadRow key={row.id} lead={row} />))}
            </ul>
        </div>
    );
}

function FollowUpRow({ followUp, overdue, canUpdate, onUpdate }) {
    const contact = followUpContact(followUp);
    const relatedId = followUp.related?.id || followUp.related_id;
    const leadHref = contact.entity === "lead" && followUp.related ? `/admin/crm/leads/${relatedId}` : null;

    return (
        <WorkRow
            name={contact.name || contact.code || "Deleted record"}
            detail={followUp.description}
            time={formatDateTime(followUp.follow_up_at)}
            timeTone={overdue ? "text-red-700" : "text-muted-foreground"}
            phone={contact.phone}
            whatsapp={contact.whatsapp}
            href={leadHref}
        >
            {canUpdate ? <Button type="button" size="sm" title="Write what happened and plan the next step" onClick={() => onUpdate(followUp)}>Write Result</Button> : null}
        </WorkRow>
    );
}

function LeadRow({ lead }) {
    return (
        <WorkRow
            name={lead.name}
            detail={lead.subject || lead.description || lead.company_name}
            phone={lead.phone}
            whatsapp={lead.whatsapp_number}
            href={`/admin/crm/leads/${lead.id}`}
        >
            <Button asChild size="sm"><Link to={`/admin/crm/leads/${lead.id}`} title={`Open ${lead.name}`}>Open Lead</Link></Button>
        </WorkRow>
    );
}

function WorkRow({ name, detail, time, timeTone, phone, whatsapp, href, children }) {
    const callHref = contactHref("phone", phone);
    const whatsappNumber = whatsappNumberFor({ whatsapp, phone });
    const whatsappHref = contactHref("whatsapp", whatsappNumber);

    return (
        <li className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0 flex-1 basis-56">
                {href ? <Link to={href} title={`Open ${name}`} className="break-words text-sm font-medium text-foreground hover:underline">{name}</Link> : <p className="break-words text-sm font-medium text-foreground">{name}</p>}
                {detail ? <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted-foreground">{detail}</p> : null}
                {time ? <p className={`mt-0.5 text-xs font-medium ${timeTone}`}>{time}</p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {callHref ? <Button asChild size="sm" variant="outline"><a href={callHref} title={`Call ${phone}`}><Phone className="size-3.5" />Call</a></Button> : null}
                {whatsappHref ? <Button asChild size="sm" variant="outline"><a href={whatsappHref} target="_blank" rel="noopener noreferrer" title={`Open WhatsApp chat with ${whatsappNumber}`}><MessageCircle className="size-3.5" />WhatsApp</a></Button> : null}
                {children}
            </div>
        </li>
    );
}
