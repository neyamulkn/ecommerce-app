import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarClock, UserRound } from "lucide-react";

import { Badge } from "@backend/components/ui/badge";
import { CrmPriorityBadge } from "../common/CrmBadges";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { display, formatDateOnly, formatMoney, interestedServiceLabel } from "../../utils/crmFormatters";

export const PIPELINE_COLUMN_PREFIX = "pipeline-column:";
export const PIPELINE_LEAD_PREFIX = "pipeline-lead:";

export default function PipelineColumn({
    canEdit = false,
    draggingId,
    dropIndicator,
    leads,
    loading,
    movingId,
    onOpenLead,
    recentlyDraggedId,
    stage,
}) {
    const { setNodeRef, isOver } = useDroppable({
        id: pipelineColumnDragId(stage.key),
        data: { type: "column", status: stage.key },
    });
    const value = leads.reduce((sum, lead) => sum + Number(lead.estimated_deal_value || 0), 0);
    const accentColor = stage.color || "#2563eb";
    const isDragging = Boolean(draggingId);
    const showColumnDrop = isDragging
        && canEdit
        && String(dropIndicator?.status || "") === String(stage.key)
        && !dropIndicator?.overLeadId;
    const leadIds = leads.map((lead) => pipelineLeadDragId(lead.id));

    return (
        <section ref={setNodeRef} className={`flex max-h-[96vh] min-h-96 flex-col overflow-hidden rounded-lg border bg-slate-50 transition ${isOver ? "border-sky-400 bg-sky-50/70 ring-2 ring-sky-100" : "border-slate-200"}`}>
            <div className="h-1 rounded-t-md" style={{ backgroundColor: accentColor }} />
            <div className="sticky top-0 z-10 border-b border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: accentColor }} />
                            <h2 className="truncate text-sm font-semibold text-foreground">{stage.name}</h2>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">{leads.length} leads - {formatMoney(value)}</div>
                    </div>
                    <Badge variant="outline">{leads.length}</Badge>
                </div>
            </div>

            <SortableContext items={leadIds} strategy={verticalListSortingStrategy}>
                <div className={`flex-1 space-y-2 overflow-y-auto p-2 transition ${isOver ? "bg-sky-50/50" : ""}`}>
                    {loading ? (
                        Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-32 animate-pulse rounded-lg border bg-white" />)
                    ) : leads.length === 0 ? (
                        <div className={`rounded-lg border border-dashed px-3 py-8 text-center text-sm transition ${isDragging && canEdit ? "border-sky-300 bg-white text-sky-600" : "border-slate-200 bg-white text-slate-400"}`}>
                            {isDragging && canEdit ? "Drop lead here" : "No leads"}
                        </div>
                    ) : leads.map((lead) => {
                        const showBefore = isDropTarget(dropIndicator, stage.key, lead.id, false);
                        const showAfter = isDropTarget(dropIndicator, stage.key, lead.id, true);

                        return (
                            <div key={lead.id} className="space-y-2">
                                {showBefore ? <PipelineDropIndicator /> : null}
                                <LeadCard
                                    disabled={!canEdit || movingId === lead.id}
                                    dragging={draggingId === lead.id}
                                    lead={lead}
                                    onOpen={() => onOpenLead(lead)}
                                    recentlyDragged={recentlyDraggedId === lead.id}
                                    status={stage.key}
                                />
                                {showAfter ? <PipelineDropIndicator /> : null}
                            </div>
                        );
                    })}
                    {showColumnDrop && leads.length > 0 ? <PipelineDropIndicator label="Drop at end" /> : null}
                </div>
            </SortableContext>
        </section>
    );
}

function LeadCard({ disabled, dragging, lead, onOpen, recentlyDragged, status }) {
    const {
        attributes,
        isDragging,
        listeners,
        setNodeRef,
        transform,
        transition,
    } = useSortable({
        id: pipelineLeadDragId(lead.id),
        data: { type: "lead", status, leadId: Number(lead.id) },
        disabled,
    });
    const style = {
        opacity: isDragging ? 0.35 : 1,
        transform: CSS.Transform.toString(transform),
        transition,
    };
    const openLead = () => {
        if (dragging || recentlyDragged) {
            return;
        }

        onOpen();
    };

    return (
        <article
            ref={setNodeRef}
            style={style}
            {...(!disabled ? listeners : {})}
            {...(!disabled ? attributes : {})}
            className={`group rounded-lg border border-slate-200 bg-white text-left shadow-sm transition hover:border-sky-200 hover:shadow-md ${disabled ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
            title={disabled ? "Open lead details" : "Click to open. Drag to move and reorder."}
            onClick={openLead}
        >
            <PipelineLeadCardContent lead={lead} />
        </article>
    );
}

export function PipelineLeadCardContent({ lead, variant = "default" }) {
    const overlay = variant === "overlay";

    return (
        <div className={`rounded-lg bg-white p-3 ${overlay ? "w-80 border border-sky-200 shadow-2xl ring-4 ring-sky-100" : ""}`}>
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                    <span className="block max-w-full truncate text-left text-sm font-semibold leading-5 text-slate-800 underline-offset-4 group-hover:text-sky-700 group-hover:underline">
                        {display(lead.name)}
                    </span>
                    <span className="mt-1 block max-w-full truncate text-left text-xs text-slate-500">
                        {display(lead.company_name || lead.email)}
                    </span>
                </div>
                <div className="shrink-0">
                    <CrmPriorityBadge value={lead.priority || "medium"} />
                </div>
            </div>

            <div className="mt-3 grid gap-2 text-xs text-slate-500">
                <CardLine icon={UserRound} value={lead.assigned_staff?.name || "Unassigned"} />
                <CardLine icon={CalendarClock} value={lead.follow_up_at ? formatDate(lead.follow_up_at) : formatDateOnly(lead.expected_closing_date)} />
            </div>

            {lead.interested_module || Number(lead.estimated_deal_value || 0) > 0 ? (
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                    {lead.interested_module ? <span className="truncate text-slate-500">{interestedServiceLabel(lead.interested_module)}</span> : <span />}
                    {Number(lead.estimated_deal_value || 0) > 0 ? <span className="shrink-0 font-semibold text-slate-800">{formatMoney(lead.estimated_deal_value)}</span> : null}
                </div>
            ) : null}
        </div>
    );
}

function CardLine({ icon: Icon, value }) {
    return (
        <div className="flex min-w-0 items-center gap-2">
            <Icon className="size-3.5 shrink-0" />
            <span className="truncate">{display(value)}</span>
        </div>
    );
}

function PipelineDropIndicator({ label = "Drop here" }) {
    return (
        <div
            className="flex min-h-20 items-center justify-center rounded-lg border border-dashed border-sky-400 bg-sky-50/80 px-3 py-4 text-xs font-semibold text-sky-700 shadow-inner shadow-sky-100"
            aria-hidden="true"
        >
            {label}
        </div>
    );
}

function isDropTarget(dropIndicator, status, leadId, insertAfter) {
    return String(dropIndicator?.status || "") === String(status)
        && Number(dropIndicator?.overLeadId) === Number(leadId)
        && Boolean(dropIndicator?.insertAfter) === insertAfter;
}

export function pipelineColumnDragId(status) {
    return `${PIPELINE_COLUMN_PREFIX}${status}`;
}

export function pipelineLeadDragId(leadId) {
    return `${PIPELINE_LEAD_PREFIX}${leadId}`;
}

export function pipelineLeadIdFromDragId(id) {
    return Number(String(id || "").replace(PIPELINE_LEAD_PREFIX, "")) || null;
}
