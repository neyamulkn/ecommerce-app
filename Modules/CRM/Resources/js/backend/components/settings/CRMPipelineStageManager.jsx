import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical, LoaderCircle, Lock, Pencil, Plus, Trash2, X } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { Card, CardContent } from "@backend/components/ui/card";
import { Input } from "@backend/components/ui/input";
import { Switch } from "@backend/components/ui/switch";
import { ColorField } from "./CRMSettingsFields";

export default function CRMPipelineStageManager({
    rows,
    outcomeRows = [],
    form = {},
    saving,
    editingStage,
    savingStage,
    setForm,
    setEditingStage,
    onAdd,
    onStartEdit,
    onCancelEdit,
    onSave,
    onDelete,
    onReorder,
    onToggleSummary,
    canManage = true,
    busy = false,
}) {
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id) {
            return;
        }

        const oldIndex = rows.findIndex((stage) => stage.id === active.id);
        const newIndex = rows.findIndex((stage) => stage.id === over.id);

        if (oldIndex === -1 || newIndex === -1) {
            return;
        }

        onReorder(arrayMove(rows, oldIndex, newIndex));
    };

    return (
        <Card className="rounded-lg">
            <CardContent className="space-y-4 p-4">
                <div>
                    <h2 className="text-base font-semibold text-foreground">Lead Pipeline Stages</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Stages control the lead status dropdown and pipeline columns. Drag stages to set pipeline order. Turn on "Leads page card" to show a stage's lead count at the top of the Leads page.</p>
                </div>

                {canManage ? <div className="grid gap-2 md:grid-cols-[1fr_180px_auto]">
                    <Input
                        value={form.name || ""}
                        placeholder="Stage name"
                        onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                    />
                    <ColorField
                        value={form.color || ""}
                        onChange={(value) => setForm((current) => ({ ...current, color: value }))}
                    />
                    <Button type="button" title="Add lead pipeline stage" disabled={saving} onClick={onAdd}>
                        {saving ? <LoaderCircle className="animate-spin" /> : <Plus />}
                        Add
                    </Button>
                </div> : null}

                <div className="divide-y rounded-md border">
                    {rows.length === 0 && outcomeRows.length === 0 ? (
                        <div className="p-3 text-sm text-muted-foreground">No pipeline stages added.</div>
                    ) : (
                        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={canManage && !busy ? handleDragEnd : undefined}>
                            <SortableContext items={rows.map((stage) => stage.id)} strategy={verticalListSortingStrategy}>
                                {rows.map((stage, index) => (
                                    <SortableStageRow
                                        key={stage.id}
                                        stage={stage}
                                        index={index}
                                        editingStage={editingStage}
                                        savingStage={savingStage}
                                        setEditingStage={setEditingStage}
                                        onStartEdit={onStartEdit}
                                        onCancelEdit={onCancelEdit}
                                        onSave={onSave}
                                        onDelete={onDelete}
                                        onToggleSummary={onToggleSummary}
                                        canManage={canManage}
                                        busy={busy}
                                    />
                                ))}
                            </SortableContext>
                        </DndContext>
                    )}
                    {/* Converted and Lost are system outcomes: always last, cannot be moved, renamed or deleted. */}
                    {outcomeRows.map((stage, index) => (
                        <div key={stage.id} className="flex flex-col gap-3 bg-white p-3 xl:flex-row xl:items-center xl:justify-between">
                            <div className="flex min-w-0 flex-1 items-start gap-2">
                                {canManage ? (
                                    <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground" title="System stage: used by Convert and Mark as Lost, so it stays at the end">
                                        <Lock className="size-4" />
                                    </span>
                                ) : null}
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {stage.color ? <span className="size-3 rounded-full border" style={{ backgroundColor: stage.color }} /> : null}
                                        <span className="truncate text-sm font-medium">{stage.name}</span>
                                        {stage.is_won ? <StageBadge className="bg-emerald-50 text-emerald-700">Won</StageBadge> : null}
                                        {stage.is_lost ? <StageBadge className="bg-rose-50 text-rose-700">Lost</StageBadge> : null}
                                    </div>
                                    <div className="mt-1 text-xs text-muted-foreground">{stage.key} - Position {rows.length + index + 1} · System stage</div>
                                </div>
                            </div>
                            <SummaryToggle stage={stage} savingStage={savingStage} canManage={canManage} onToggle={onToggleSummary} />
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}

function SortableStageRow({
    stage,
    index,
    editingStage,
    savingStage,
    setEditingStage,
    onStartEdit,
    onCancelEdit,
    onSave,
    onDelete,
    onToggleSummary,
    canManage,
    busy,
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: stage.id, disabled: !canManage || busy });

    return (
        <div
            ref={setNodeRef}
            className={`flex flex-col gap-3 bg-white p-3 xl:flex-row xl:items-center xl:justify-between ${isDragging ? "relative z-10 opacity-80 shadow-sm" : ""}`}
            style={{ transform: CSS.Transform.toString(transform), transition }}
        >
            <div className="flex min-w-0 flex-1 items-start gap-2">
                {canManage ? <Button type="button" size="icon-sm" variant="ghost" title="Drag stage to reorder" {...attributes} {...listeners}>
                    <GripVertical />
                </Button> : null}
                {editingStage?.id === stage.id ? (
                    <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-[1fr_180px]">
                        <Input
                            value={editingStage.name}
                            placeholder="Stage name"
                            onChange={(event) => setEditingStage((current) => ({ ...current, name: event.target.value }))}
                        />
                        <ColorField
                            value={editingStage.color}
                            onChange={(value) => setEditingStage((current) => ({ ...current, color: value }))}
                        />
                    </div>
                ) : (
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            {stage.color ? <span className="size-3 rounded-full border" style={{ backgroundColor: stage.color }} /> : null}
                            <span className="truncate text-sm font-medium">{stage.name}</span>
                            {stage.is_won ? <StageBadge className="bg-emerald-50 text-emerald-700">Won</StageBadge> : null}
                            {stage.is_lost ? <StageBadge className="bg-rose-50 text-rose-700">Lost</StageBadge> : null}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">{stage.key} - Position {index + 1}</div>
                    </div>
                )}
            </div>
            <div className="flex items-center gap-3">
            <SummaryToggle stage={stage} savingStage={savingStage} canManage={canManage} onToggle={onToggleSummary} />
            {canManage ? <div className="flex gap-1">
                {editingStage?.id === stage.id ? (
                    <>
                        <Button type="button" size="icon-sm" title="Save stage" disabled={savingStage === `stage:${stage.id}`} onClick={() => onSave(stage)}>
                            {savingStage === `stage:${stage.id}` ? <LoaderCircle className="animate-spin" /> : <Check />}
                        </Button>
                        <Button type="button" size="icon-sm" variant="outline" title="Cancel edit" onClick={onCancelEdit}>
                            <X />
                        </Button>
                    </>
                ) : (
                    <Button type="button" size="icon-sm" variant="outline" title="Edit stage" onClick={() => onStartEdit(stage)}>
                        <Pencil />
                    </Button>
                )}
                <Button type="button" size="icon-sm" variant="destructive" title="Delete stage" onClick={() => onDelete(stage)}>
                    <Trash2 />
                </Button>
            </div> : null}
            </div>
        </div>
    );
}

function SummaryToggle({ stage, savingStage, canManage, onToggle }) {
    const id = `stage-summary-${stage.id}`;

    return (
        <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground" title="Show this stage's lead count as a card on the Leads page">
            <Switch
                id={id}
                checked={Boolean(stage.show_in_summary)}
                disabled={!canManage || !onToggle || savingStage === `summary:${stage.id}`}
                onCheckedChange={(checked) => onToggle?.(stage, checked)}
            />
            Leads page card
        </label>
    );
}

function StageBadge({ children, className = "bg-slate-100 text-muted-foreground" }) {
    return <span className={`rounded px-2 py-0.5 text-xs ${className}`}>{children}</span>;
}
