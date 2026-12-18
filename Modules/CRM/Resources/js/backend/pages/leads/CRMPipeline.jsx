import { useEffect, useMemo, useState } from "react";
import {
    closestCenter,
    closestCorners,
    DndContext,
    DragOverlay,
    MeasuringStrategy,
    PointerSensor,
    pointerWithin,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";
import LeadViewToggle from "../../components/leads/LeadViewToggle";
import PipelineColumn, {
    PIPELINE_COLUMN_PREFIX,
    PipelineLeadCardContent,
    pipelineLeadIdFromDragId,
} from "../../components/pipeline/PipelineColumn";
import { crmMetaScopes, crmService } from "../../services/crmService";
import { buildCrmOptions, initialFormData, normalizePayload } from "../../utils/crmFormHelpers";
import { formatMoney, interestedServiceKeys, toOptions } from "../../utils/crmFormatters";

export default function CRMPipeline() {
    const navigate = useNavigate();
    const can = useCan();
    const [leads, setLeads] = useState([]);
    const [meta, setMeta] = useState({});
    const [filters, setFilters] = useState(defaultPipelineFilters());
    const [loading, setLoading] = useState(true);
    const [draggingId, setDraggingId] = useState(null);
    const [dropIndicator, setDropIndicator] = useState(null);
    const [movingId, setMovingId] = useState(null);
    const [recentlyDraggedId, setRecentlyDraggedId] = useState(null);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
    const options = useMemo(() => buildCrmOptions(meta), [meta]);
    const canCreateLead = can("crm-leads-create");
    const canEditLead = can("crm-leads-edit");

    const stages = useMemo(() => {
        const configured = meta.pipeline_stages?.lead || [];

        return configured.map((stage) => ({
            key: stage.key,
            name: stage.name,
            color: stage.color,
            is_won: stage.is_won,
            is_lost: stage.is_lost,
        }));
    }, [meta]);
    const activeStages = useMemo(() => stages.filter((stage) => !stage.is_won && !stage.is_lost && !["converted", "won", "lost"].includes(stage.key)), [stages]);

    const filterFields = useMemo(() => buildPipelineFilterFields(options), [options]);

    const filteredLeads = useMemo(() => {
        const needle = filters.search.trim().toLowerCase();

        return leads.filter((lead) => {
            const matchesSearch = !needle || [
                lead.lead_code,
                lead.name,
                lead.company_name,
                lead.email,
                lead.phone,
                lead.source,
                lead.interested_module,
            ].filter(Boolean).join(" ").toLowerCase().includes(needle);
            const matchesPriority = !filters.priority || lead.priority === filters.priority;
            const matchesAssignedTo = !filters.assigned_to || String(lead.assigned_to || "") === String(filters.assigned_to);
            const matchesSource = !filters.source || lead.source === filters.source;
            const matchesInterestedModule = !filters.interested_module || interestedServiceKeys(lead.interested_module).includes(filters.interested_module);
            const matchesFollowUpDue = !filters.follow_up_due || (lead.follow_up_at && new Date(lead.follow_up_at) <= new Date());

            return matchesSearch
                && matchesPriority
                && matchesAssignedTo
                && matchesSource
                && matchesInterestedModule
                && matchesFollowUpDue;
        });
    }, [leads, filters]);

    const grouped = useMemo(() => activeStages.reduce((items, stage) => {
        items[stage.key] = filteredLeads.filter((lead) => lead.status === stage.key);
        return items;
    }, {}), [activeStages, filteredLeads]);

    const load = () => {
        setLoading(true);
        Promise.all([
            crmService.list("leads", { lead_scope: "active", pipeline_view: true, per_page: 200 }),
            crmService.meta(crmMetaScopes.pipeline),
        ])
            .then(([records, metaResponse]) => {
                setLeads(normalizeBoardLeads(records.data?.data?.items || []));
                setMeta(metaResponse.data?.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load lead pipeline"))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        load();
    }, []);

    const activeLead = useMemo(
        () => leads.find((item) => Number(item.id) === Number(draggingId)),
        [draggingId, leads],
    );

    const handleDragStart = ({ active }) => {
        setDraggingId(pipelineLeadIdFromDragId(active?.id));
        setDropIndicator(null);
        setRecentlyDraggedId(null);
    };

    const holdClickAfterDrag = (leadId) => {
        setRecentlyDraggedId(leadId);
        window.setTimeout(() => {
            setRecentlyDraggedId((current) => current === leadId ? null : current);
        }, 120);
    };

    const handleDragOver = ({ active, over }) => {
        const leadId = pipelineLeadIdFromDragId(active?.id);
        const overData = dragTargetFromOver(over, leads);
        const lead = leads.find((item) => Number(item.id) === Number(leadId));

        if (!canEditLead || !lead || !overData.status || String(lead.status || "new") === String(overData.status)) {
            setDropIndicator(null);
            return;
        }

        setDropIndicator({
            status: overData.status,
            overLeadId: overData.overLeadId,
            insertAfter: overData.overLeadId ? shouldInsertAfter(active, over) : true,
        });
    };

    const handleDragEnd = async ({ active, over }) => {
        const leadId = pipelineLeadIdFromDragId(active?.id);
        const overData = dragTargetFromOver(over, leads);
        const lead = leads.find((item) => Number(item.id) === Number(leadId));

        setDraggingId(null);
        setDropIndicator(null);
        holdClickAfterDrag(leadId);

        if (!canEditLead || !lead || !overData.status || Number(overData.overLeadId) === Number(leadId)) {
            return;
        }

        const previous = leads;
        const nextLeads = moveLeadOnBoard(
            leads,
            leadId,
            overData.status,
            overData.overLeadId,
            resolveInsertAfter(leads, lead, overData, active, over),
        );

        if (sameBoardOrder(previous, nextLeads)) {
            return;
        }

        setMovingId(leadId);
        setLeads(nextLeads);

        try {
            const response = await crmService.reorderLeads(buildReorderPayload(nextLeads));
            const updated = response.data?.data || [];

            if (Array.isArray(updated) && updated.length > 0) {
                setLeads((current) => {
                    const updatedById = new Map(updated.map((item) => [Number(item.id), item]));

                    return normalizeBoardLeads(current.map((item) => updatedById.get(Number(item.id)) || item));
                });
            }

            toastNotify.success("Lead order updated.");
        } catch (error) {
            setLeads(previous);
            toastNotify.error(error.response?.data?.message || "Failed to update lead order");
        } finally {
            setMovingId(null);
        }
    };

    const handleDragCancel = ({ active }) => {
        const leadId = pipelineLeadIdFromDragId(active?.id);

        setDraggingId(null);
        setDropIndicator(null);
        holdClickAfterDrag(leadId);
    };

    const totalValue = filteredLeads.reduce((sum, lead) => sum + Number(lead.estimated_deal_value || 0), 0);

    const openLeadCreateModal = () => {
        openFormModal({
            mode: "create",
            title: "Add Lead",
            buttonName: "Create",
            maxWidth: "w-[min(980px,calc(100vw-2rem))]",
            formColumns: 2,
            initialData: initialFormData(leadFormFields(options)),
            fields: leadFormFields(options),
            onSubmit: async ({ inputValues }) => {
                const response = await crmService.create("leads", normalizePayload("leads", inputValues));
                toastNotify.success(response.data?.message || "Lead created.");
                load();
                return response;
            },
        });
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Lead Pipeline</h1>
                    <div className="mt-2 flex flex-wrap gap-2 text-sm text-muted-foreground">
                        <span>{filteredLeads.length} leads</span>
                        <span>{formatMoney(totalValue)} value</span>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {canCreateLead ? <Button type="button" title="Add Lead" onClick={openLeadCreateModal}>
                        <Plus />
                        Add Lead
                    </Button> : null}
                </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
                <LeadViewToggle active="kanban" />
                <DataTableFilters
                    variant="dropdown"
                    fields={filterFields}
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    className="border-0 bg-transparent p-0 shadow-none md:flex-1"
                />
            </div>

            <DndContext
                collisionDetection={pipelineCollisionDetection}
                measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
                sensors={sensors}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragEnd={handleDragEnd}
                onDragCancel={handleDragCancel}
            >
                <div className="grid min-h-[98vh] gap-4 overflow-x-auto pb-2 lg:grid-flow-col lg:auto-cols-[minmax(280px,1fr)]">
                    {activeStages.length === 0 ? (
                        <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
                            Add Lead Pipeline Stages from CRM Settings to start using the board.
                        </div>
                    ) : activeStages.map((stage) => (
                        <PipelineColumn
                            key={stage.key}
                            canEdit={canEditLead}
                            draggingId={draggingId}
                            dropIndicator={dropIndicator}
                            stage={stage}
                            leads={grouped[stage.key] || []}
                            loading={loading}
                            movingId={movingId}
                            onOpenLead={(lead) => navigate(`/admin/crm/leads/${lead.id}`)}
                            recentlyDraggedId={recentlyDraggedId}
                        />
                    ))}
                </div>
                <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)" }}>
                    {activeLead ? (
                        <PipelineLeadCardContent lead={activeLead} variant="overlay" />
                    ) : null}
                </DragOverlay>
            </DndContext>
        </div>
    );
}

function defaultPipelineFilters() {
    return {
        search: "",
        priority: "",
        assigned_to: "",
        source: "",
        interested_module: "",
        follow_up_due: "",
    };
}

function buildPipelineFilterFields(options) {
    return [
        {
            name: "search",
            type: "text",
            placeholder: "Search leads...",
            showInToolbar: true,
        },
        {
            name: "priority",
            type: "select",
            placeholder: "All Priorities",
            options: toOptions(options.priority || []),
        },
        {
            name: "assigned_to",
            type: "select",
            placeholder: "All Staff",
            options: toOptions(options.assigned_to || []),
        },
        {
            name: "source",
            type: "select",
            placeholder: "All Sources",
            options: toOptions(options.source || []),
        },
        {
            name: "interested_module",
            type: "select",
            placeholder: "All Services",
            options: toOptions(options.interested_module || []),
        },
        {
            name: "follow_up_due",
            type: "select",
            placeholder: "Follow-up",
            options: [{ value: "1", label: "Due now" }],
        },
    ];
}

function leadFormFields(options = {}) {
    return [
        { name: "name", label: "Full Name", type: "text", required: true, placeholder: "Enter lead name" },
        { name: "company_name", label: "Company Name", type: "text", placeholder: "Enter company name" },
        { name: "email", label: "Email", type: "email", placeholder: "Enter email address" },
        { name: "phone", label: "Phone", type: "text", placeholder: "Enter phone number" },
        { name: "whatsapp_number", label: "WhatsApp Number", type: "text", placeholder: "Enter WhatsApp number" },
        { name: "website", label: "Website", type: "url", placeholder: "https://example.com" },
        { name: "country", label: "Country", type: "text", placeholder: "Enter country" },
        { name: "address", label: "Address", type: "textarea", placeholder: "Enter address"},
        { name: "source", label: "Source", type: "select", required: true, options: selectOptions(options.source) },
        { name: "status", label: "Status", type: "select", required: true, options: selectOptions(options.status) },
        { name: "priority", label: "Priority", type: "select", options: selectOptions(options.priority) },
        { name: "interested_module", label: "Interested Service", type: "multi-select", options: toOptions(options.interested_module || []), placeholder: "Select services" },
        { name: "estimated_deal_value", label: "Estimated Deal Value", type: "number", placeholder: "Enter estimated deal value" },
        { name: "assigned_to", label: "Assigned To", type: "select", options: selectOptions(options.assigned_to) },
        { name: "description", label: "Description", type: "textarea", placeholder: "Enter description", colSpan: "full" },
    ];
}

function selectOptions(values = []) {
    return [{ value: "", label: "Select" }, ...toOptions(values)];
}

function buildReorderPayload(rows) {
    return normalizeBoardLeads(rows).map((lead) => ({
        id: lead.id,
        status: lead.status || "new",
        sort_order: lead.sort_order || 0,
    }));
}

function dragTargetFromOver(over, rows) {
    if (!over?.id) {
        return {};
    }

    const id = String(over.id);
    const data = over.data?.current || {};

    if (data.type === "column" || id.startsWith(PIPELINE_COLUMN_PREFIX)) {
        return {
            status: data.status || id.replace(PIPELINE_COLUMN_PREFIX, ""),
            overLeadId: null,
        };
    }

    const overLeadId = data.leadId || pipelineLeadIdFromDragId(id);
    const overLead = rows.find((item) => Number(item.id) === Number(overLeadId));

    return {
        status: data.status || overLead?.status || "new",
        overLeadId,
    };
}

function moveLeadOnBoard(rows, leadId, nextStatus, overLeadId = null, insertAfter = false) {
    const activeId = Number(leadId);
    const activeLead = rows.find((item) => Number(item.id) === activeId);

    if (!activeLead) {
        return rows;
    }

    const sourceStatus = activeLead.status || "new";
    const targetStatus = nextStatus || sourceStatus;
    const withoutActive = rows.filter((item) => Number(item.id) !== activeId);
    const grouped = groupLeadsByStatus(withoutActive);
    const targetLeads = [...(grouped[targetStatus] || [])];
    const targetIndex = overLeadId
        ? targetLeads.findIndex((item) => Number(item.id) === Number(overLeadId))
        : targetLeads.length;
    const insertIndex = targetIndex >= 0
        ? targetIndex + (insertAfter ? 1 : 0)
        : targetLeads.length;

    targetLeads.splice(insertIndex, 0, {
        ...activeLead,
        status: targetStatus,
    });
    grouped[targetStatus] = targetLeads;

    return Object.entries(grouped).flatMap(([, leads]) => leads).map((lead, index, allLeads) => ({
        ...lead,
        sort_order: allLeads
            .filter((item) => String(item.status || "new") === String(lead.status || "new"))
            .findIndex((item) => Number(item.id) === Number(lead.id)),
    }));
}

function groupLeadsByStatus(rows) {
    return normalizeBoardLeads(rows).reduce((groups, lead) => {
        const key = lead.status || "new";
        groups[key] = [...(groups[key] || []), lead];
        return groups;
    }, {});
}

function normalizeBoardLeads(rows = []) {
    return [...rows].sort((first, second) => {
        const statusCompare = String(first.status || "new").localeCompare(String(second.status || "new"));

        if (statusCompare !== 0) {
            return statusCompare;
        }

        const orderCompare = Number(first.sort_order || 0) - Number(second.sort_order || 0);

        if (orderCompare !== 0) {
            return orderCompare;
        }

        return Number(first.id || 0) - Number(second.id || 0);
    });
}

function sameBoardOrder(previousRows, nextRows) {
    return previousRows.length === nextRows.length
        && previousRows.every((lead, index) => {
            const nextLead = nextRows[index];

            return Number(lead.id) === Number(nextLead?.id)
                && String(lead.status || "new") === String(nextLead?.status || "new")
                && Number(lead.sort_order || 0) === Number(nextLead?.sort_order || 0);
        });
}

function pipelineCollisionDetection(args) {
    const pointerCollisions = pointerWithin(args);
    const collisionType = (collision) => collision.data?.droppableContainer?.data?.current?.type;
    const leadHit = pointerCollisions.find((collision) => collisionType(collision) === "lead");

    if (leadHit) {
        return [leadHit];
    }

    const columnHit = pointerCollisions.find((collision) => collisionType(collision) === "column");

    if (!columnHit) {
        return closestCorners(args);
    }

    // Pointer is inside a column but between cards: snap to the nearest card of that column only.
    const status = columnHit.data.droppableContainer.data.current.status;
    const columnLeads = args.droppableContainers.filter((container) => container.id !== args.active.id
        && container.data.current?.type === "lead"
        && String(container.data.current?.status) === String(status));

    return columnLeads.length > 0
        ? closestCenter({ ...args, droppableContainers: columnLeads })
        : [columnHit];
}

function resolveInsertAfter(rows, lead, overData, active, over) {
    if (!overData.overLeadId) {
        return false;
    }

    // Same column: follow the sortable preview (arrayMove semantics).
    if (String(lead.status || "new") === String(overData.status)) {
        const columnIds = rows
            .filter((item) => String(item.status || "new") === String(overData.status))
            .map((item) => Number(item.id));

        return columnIds.indexOf(Number(lead.id)) < columnIds.indexOf(Number(overData.overLeadId));
    }

    return shouldInsertAfter(active, over);
}

function shouldInsertAfter(active, over) {
    const activeRect = active?.rect?.current?.translated ?? active?.rect?.current?.initial;
    const activeCenter = activeRect ? activeRect.top + (activeRect.height / 2) : NaN;
    const overTop = over?.rect?.top;
    const overHeight = over?.rect?.height || 0;

    if (!Number.isFinite(activeCenter) || !Number.isFinite(overTop)) {
        return false;
    }

    return activeCenter > overTop + (overHeight / 2);
}
