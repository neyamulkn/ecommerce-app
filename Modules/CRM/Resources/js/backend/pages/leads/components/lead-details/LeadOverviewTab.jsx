import {
    Building2,
    CalendarClock,
    CheckCircle2,
    CircleDollarSign,
    CircleSlash2,
    ClipboardCheck,
    ClipboardList,
    FileText,
    Globe,
    Mail,
    MapPin,
    MessageCircle,
    Phone,
    ReceiptText,
    Tag,
    UserRound,
} from "lucide-react";

import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import { CrmStatusBadge } from "../../../../components/common/CrmBadges";
import { contactHref, whatsappNumberFor } from "../../../../components/common/FollowUpContactCard";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { display, formatDateOnly, formatMoney, interestedServiceLabel, label, toOptions } from "../../../../utils/crmFormatters";

export default function LeadOverviewTab({ lead, analytics, related, meta, permissions = {}, visibility = {}, onAdd }) {
    const latestFollowUp = related.follow_ups?.[0];
    const nextFollowUpAt = analytics.next_follow_up_at || lead.follow_up_at;
    const lastContactedAt = lead.last_contacted_at || latestFollowUp?.follow_up_at;
    const fullAddress = [lead.address, lead.city, lead.state, lead.country].filter(Boolean).join(", ");
    const websiteUrl = normalizeWebsiteUrl(lead.website);
    const hasTaskModule = visibility.tasks === true;
    const salesDocumentCount = (related.proposals?.length || 0) + (related.quotations?.length || 0);
    const supportingRecordCount = (analytics.note_count || 0) + (analytics.document_count || 0);
    const tagValues = normalizeTagValues(lead.tags);
    const isOpen = !lead.converted_at && !lead.lost_at && lead.status !== "lost";
    const overdueCount = analytics.overdue_follow_up_count || 0;
    const isDatePassed = Boolean(nextFollowUpAt) && new Date(nextFollowUpAt) < new Date();
    const isOverdue = isOpen && (overdueCount > 0 || isDatePassed);
    const whatsappNumber = whatsappNumberFor({ whatsapp: lead.whatsapp_number, phone: lead.phone });
    const callHref = contactHref("phone", lead.phone);
    const whatsappHref = contactHref("whatsapp", whatsappNumber);

    return (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
            {lead.converted_at ? (
                <OutcomeNotice
                    icon={CheckCircle2}
                    title="Converted to Customer"
                    description={`Converted on ${formatDateTime(lead.converted_at)}. This lead is now read-only; continue work from the linked customer record.`}
                    tone="emerald"
                />
            ) : lead.status === "lost" || lead.lost_at ? (
                <OutcomeNotice
                    icon={CircleSlash2}
                    title="Lead Marked as Lost"
                    description={[lead.lost_reason_note || label(lead.lost_reason), lead.lost_at ? `Closed on ${formatDateTime(lead.lost_at)}` : null].filter(Boolean).join(" — ")}
                    tone="rose"
                />
            ) : null}

            <div className="order-2 space-y-4 xl:order-none">
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <SectionHeader title="Contact Information" description="Primary contact details and location." icon={UserRound} />
                    <div className="grid md:grid-cols-2">
                        <InfoRow label="Company" value={lead.company_name} icon={Building2} />
                        <InfoRow label="Email" value={lead.email} icon={Mail} href={lead.email ? `mailto:${lead.email}` : null} />
                        <InfoRow label="Phone" value={lead.phone} icon={Phone} href={lead.phone ? `tel:${lead.phone}` : null} />
                        <InfoRow label="WhatsApp" value={lead.whatsapp_number} icon={MessageCircle} href={contactHref("whatsapp", lead.whatsapp_number)} external />
                        <InfoRow label="Website" value={lead.website} icon={Globe} href={websiteUrl} external />
                        <InfoRow label="Address" value={fullAddress} icon={MapPin} />
                    </div>
                </section>

                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <SectionHeader title="Lead Details" description="Qualification, ownership and source details." icon={Tag} />
                    <div className="grid md:grid-cols-2">
                        <InfoRow label="Interested Service" value={interestedServiceLabel(lead.interested_module, meta.static?.interested_services || []) || null} />
                        <InfoRow label="Source" value={lead.source ? label(lead.source) : null} />
                        <InfoRow label="Priority" value={lead.priority ? label(lead.priority) : null} />
                        <InfoRow label="Assigned Staff" value={lead.assigned_staff?.name} icon={UserRound} />
                        <InfoRow label="Last Contacted" value={lastContactedAt ? formatDateTime(lastContactedAt) : null} icon={CalendarClock} />
                        {tagValues.length ? <div className="border-b border-slate-100 px-4 py-3.5 md:border-l">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400"><Tag className="size-3.5" />Tags</div>
                            <Tags tags={tagValues} options={meta.static?.tags || meta.static?.lead_tags || []} />
                        </div> : null}
                    </div>
                    {lead.description ? (
                        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-4">
                            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Description</div>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{lead.description}</p>
                        </div>
                    ) : null}
                </section>
            </div>

            <aside className="order-1 space-y-4 xl:order-none">
                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-semibold text-slate-950">Next Action</h2>
                            <p className="mt-1 text-sm text-slate-500">Keep this lead moving forward.</p>
                        </div>
                        <CrmStatusBadge entity="leads" value={lead.status} meta={meta} />
                    </div>

                    {isOpen && (callHref || whatsappHref) ? (
                        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                            {callHref ? <Button asChild><a href={callHref} title={`Call ${lead.phone}`}><Phone className="size-4" />Call</a></Button> : null}
                            {whatsappHref ? <Button asChild variant="outline"><a href={whatsappHref} target="_blank" rel="noopener noreferrer" title={`Open WhatsApp chat with ${whatsappNumber}`}><MessageCircle className="size-4" />WhatsApp</a></Button> : null}
                        </div>
                    ) : null}

                    <div className="mt-4 space-y-3">
                        <ActionCard
                            icon={CalendarClock}
                            label="Next follow-up"
                            value={nextFollowUpAt ? formatDateTime(nextFollowUpAt) : "Not scheduled"}
                            helper={nextFollowUpHelper(nextFollowUpAt, overdueCount, isDatePassed)}
                            overdue={isOverdue}
                        />
                        {visibility.followUps ? <ActionCard
                            icon={Phone}
                            label="Latest follow-up"
                            value={latestFollowUp ? label(latestFollowUp.follow_up_type) : "No follow-up logged"}
                            helper={latestFollowUp ? display(latestFollowUp.result || latestFollowUp.status) : "Add the first contact update"}
                        /> : null}
                    </div>

                    {permissions["follow-ups"]?.create || permissions.tasks?.create ? (
                        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                            {permissions["follow-ups"]?.create ? <QuickButton title="Add follow-up" icon={Phone} onClick={() => onAdd("follow-ups")} label="Add Follow-up" /> : null}
                            {permissions.tasks?.create ? <QuickButton title="Add task" icon={ClipboardList} onClick={() => onAdd("tasks")} label="Add Task" /> : null}
                        </div>
                    ) : null}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div>
                        <h2 className="text-base font-semibold text-slate-950">Lead Snapshot</h2>
                        <p className="mt-1 text-sm text-slate-500">Value, progress and supporting records at a glance.</p>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                        <SnapshotItem icon={CircleDollarSign} label="Deal Value" value={formatMoney(analytics.estimated_deal_value || lead.estimated_deal_value)} />
                        <SnapshotItem icon={CalendarClock} label="Expected Close" value={formatDateOnly(lead.expected_closing_date)} />
                        {visibility.followUps ? <SnapshotItem icon={Phone} label="Follow-ups" value={`${analytics.completed_follow_up_count || 0} of ${analytics.follow_up_count || 0}`} helper="completed" /> : null}
                        {hasTaskModule ? <SnapshotItem icon={ClipboardCheck} label="Tasks" value={`${analytics.open_task_count || 0} of ${analytics.task_count || 0}`} helper={analytics.overdue_task_count ? `${analytics.overdue_task_count} overdue` : "still open"} alert={Boolean(analytics.overdue_task_count)} /> : null}
                        {visibility.salesDocuments ? <SnapshotItem icon={ReceiptText} label="Proposals / Quotes" value={salesDocumentCount} helper="linked sales documents" /> : null}
                        {visibility.notes || visibility.documents ? <SnapshotItem icon={FileText} label="Records" value={supportingRecordCount} helper="notes & documents" /> : null}
                    </div>
                </section>
            </aside>
        </div>
    );
}

function nextFollowUpHelper(nextFollowUpAt, overdueCount, isDatePassed) {
    if (overdueCount > 0) return `${overdueCount} ${overdueCount === 1 ? "follow-up is" : "follow-ups are"} overdue. Contact the customer.`;
    if (isDatePassed) return "This date has passed. Contact the customer and update it.";
    return nextFollowUpAt ? "Scheduled contact" : "Add a follow-up so this lead is not forgotten.";
}

function SectionHeader({ title, description, icon: Icon }) {
    return (
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><Icon className="size-4.5" /></span>
            <div>
                <h2 className="text-base font-semibold text-slate-950">{title}</h2>
                <p className="mt-0.5 text-sm text-slate-500">{description}</p>
            </div>
        </div>
    );
}

function OutcomeNotice({ icon: Icon, title, description, tone }) {
    const styles = tone === "emerald"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-rose-200 bg-rose-50 text-rose-800";

    return (
        <section className={`flex items-start gap-3 rounded-xl border p-4 xl:col-span-2 ${styles}`}>
            <Icon className="mt-0.5 size-5 shrink-0" />
            <div>
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="mt-1 text-sm leading-5 opacity-80">{description}</p>
            </div>
        </section>
    );
}

function InfoRow({ label: labelText, value, icon: Icon, href, external = false }) {
    if (value === undefined || value === null || value === "") return null;

    const content = display(value);

    return (
        <div className="min-w-0 border-b border-slate-100 px-4 py-3.5 md:odd:border-r">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {Icon ? <Icon className="size-3.5" /> : null}
                {labelText}
            </div>
            {href ? (
                <a href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className="mt-1.5 block truncate text-sm font-medium text-sky-700 hover:underline" title={content}>{content}</a>
            ) : (
                <div className="mt-1.5 break-words text-sm font-medium text-slate-800">{content}</div>
            )}
        </div>
    );
}

function ActionCard({ icon: Icon, label: labelText, value, helper, overdue = false }) {
    return (
        <div className={`rounded-lg border p-3.5 ${overdue ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-slate-50"}`}>
            <div className="flex items-start gap-3">
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg bg-white ${overdue ? "text-rose-600" : "text-sky-700"}`}><Icon className="size-4" /></span>
                <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{labelText}</div>
                    <div className="mt-1 break-words text-sm font-semibold text-slate-900">{display(value)}</div>
                    <div className={`mt-1 text-xs ${overdue ? "font-medium text-rose-700" : "text-slate-500"}`}>{display(helper)}</div>
                </div>
            </div>
        </div>
    );
}

function SnapshotItem({ icon: Icon, label: labelText, value, helper, alert = false, className = "" }) {
    return (
        <div className={`rounded-lg border border-slate-200 bg-slate-50 p-3 ${className}`}>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400"><Icon className="size-3.5" />{labelText}</div>
            <div className={`mt-2 text-lg font-semibold ${alert ? "text-rose-700" : "text-slate-900"}`}>{display(value)}</div>
            {helper ? <div className="mt-0.5 text-xs text-slate-500">{helper}</div> : null}
        </div>
    );
}

function Tags({ tags, options }) {
    const values = normalizeTagValues(tags);
    const tagsByValue = new Map(toOptions(options).map((option) => [option.value, option]));

    return (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
            {values.length ? values.map((tag) => {
                const option = tagsByValue.get(tag);
                const color = option?.color;

                return <Badge key={tag} variant="outline" className={color ? "" : "border-slate-200 bg-white text-slate-600"} style={color ? { borderColor: colorWithOpacity(color, 0.27), backgroundColor: colorWithOpacity(color, 0.07), color } : undefined}>{option?.label || display(tag)}</Badge>;
            }) : <span className="text-sm font-medium text-slate-800">-</span>}
        </div>
    );
}

function normalizeTagValues(tags) {
    return Array.isArray(tags) ? tags.map(String).filter(Boolean) : typeof tags === "string" ? tags.split(",").map((tag) => tag.trim()).filter(Boolean) : [];
}

function QuickButton({ title, icon: Icon, label: labelText, onClick }) {
    return <Button type="button" variant="outline" title={title} className="justify-start" onClick={onClick}><Icon className="size-4" />{labelText}</Button>;
}

function normalizeWebsiteUrl(value) {
    if (!value) return null;
    return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

function colorWithOpacity(color, opacity) {
    const normalized = String(color || "").trim();
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(normalized)
        ? normalized.length === 4
            ? `#${normalized.slice(1).split("").map((character) => character.repeat(2)).join("")}`
            : normalized
        : null;

    return hex ? `${hex}${Math.round(opacity * 255).toString(16).padStart(2, "0")}` : "transparent";
}
