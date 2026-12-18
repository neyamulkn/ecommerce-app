import { useState } from "react";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Columns3, GripVertical, RotateCcw, Search } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";

/**
 * Column chooser for the Leads table. Shown columns can be dragged into order; hidden ones are
 * listed separately and come back at their previous position when ticked again.
 * `order` holds every column key (hidden ones too).
 */
export default function LeadColumnPicker({ columns, order, visibleKeys, onChange, onReset }) {
    const [search, setSearch] = useState("");
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
    const visible = new Set(visibleKeys);
    const columnsByKey = new Map(columns.map((column) => [column.key, column]));
    const needle = search.trim().toLowerCase();
    const matches = (column) => !needle || column.label.toLowerCase().includes(needle);
    const shownColumns = order.filter((key) => visible.has(key)).map((key) => columnsByKey.get(key)).filter(Boolean);
    const hiddenColumns = order.filter((key) => !visible.has(key)).map((key) => columnsByKey.get(key)).filter(Boolean);
    const filteredShown = shownColumns.filter(matches);
    const filteredHidden = hiddenColumns.filter(matches);

    const setVisible = (key, checked) => {
        if (!checked && visible.size === 1) return;

        onChange({
            order,
            visible: order.filter((columnKey) => (columnKey === key ? checked : visible.has(columnKey))),
        });
    };

    const showAll = () => onChange({ order, visible: [...order] });

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id) return;

        const nextOrder = arrayMove(order, order.indexOf(active.id), order.indexOf(over.id));

        onChange({ order: nextOrder, visible: nextOrder.filter((key) => visible.has(key)) });
    };

    return (
        <DropdownMenu onOpenChange={(open) => !open && setSearch("")}>
            <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" className="h-9 gap-2 border-cPrimary600 text-cPrimary700 hover:bg-cHintBlue" title="Show, hide or reorder table columns">
                    <Columns3 size={15} />
                    <span>Columns</span>
                    <span className="rounded-full bg-primary/10 px-1.5 text-xs font-semibold text-primary">{shownColumns.length}</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="flex flex-col overflow-hidden p-0"
                /* Inline sizes: package bundles ship no CSS, so arbitrary Tailwind sizes may not exist in the host stylesheet. */
                style={{ width: "min(24rem, calc(100vw - 2rem))", maxHeight: "min(600px, 75vh)" }}
            >
                <div className="space-y-2.5 border-b px-3 pb-3 pt-3">
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">Table columns</p>
                        <p className="text-xs text-muted-foreground">
                            {shownColumns.length} of {columns.length} shown
                        </p>
                    </div>
                    <label className="relative block">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                            type="text"
                            value={search}
                            placeholder="Find a column..."
                            title="Find a column"
                            className="h-8 w-full rounded-md border bg-background pl-8 pr-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                            onChange={(event) => setSearch(event.target.value)}
                            onKeyDown={(event) => event.stopPropagation()}
                        />
                    </label>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
                    <SectionTitle>Shown · drag to reorder</SectionTitle>
                    {filteredShown.length ? (
                        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
                            <SortableContext items={filteredShown.map((column) => column.key)} strategy={verticalListSortingStrategy}>
                                <div className="space-y-0.5">
                                    {filteredShown.map((column) => (
                                        <ShownColumnRow
                                            key={column.key}
                                            column={column}
                                            position={shownColumns.indexOf(column) + 1}
                                            draggable={!needle}
                                            locked={visible.size === 1}
                                            onHide={() => setVisible(column.key, false)}
                                        />
                                    ))}
                                </div>
                            </SortableContext>
                        </DndContext>
                    ) : (
                        <EmptyText>{needle ? "No shown column matches." : "No columns shown."}</EmptyText>
                    )}

                    <SectionTitle className="mt-3">Hidden</SectionTitle>
                    {filteredHidden.length ? (
                        <div className="space-y-0.5">
                            {filteredHidden.map((column) => (
                                <label
                                    key={column.key}
                                    htmlFor={`lead-column-${column.key}`}
                                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-slate-50 hover:text-foreground"
                                    title={`Show ${column.label}`}
                                >
                                    <Checkbox id={`lead-column-${column.key}`} checked={false} onCheckedChange={() => setVisible(column.key, true)} />
                                    <span className="flex-1 truncate">{column.label}</span>
                                </label>
                            ))}
                        </div>
                    ) : (
                        <EmptyText>{needle ? "No hidden column matches." : "Every column is shown."}</EmptyText>
                    )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t bg-muted/30 px-3 py-2">
                    <button
                        type="button"
                        title="Show every column"
                        disabled={hiddenColumns.length === 0}
                        className="text-xs font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-40"
                        onClick={showAll}
                    >
                        Show all
                    </button>
                    <button
                        type="button"
                        title="Restore the default columns and order"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                        onClick={onReset}
                    >
                        <RotateCcw className="size-3.5" />
                        Reset to default
                    </button>
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function ShownColumnRow({ column, position, draggable, locked, onHide }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: column.key, disabled: !draggable });

    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={`flex items-center gap-2 rounded-md border px-1.5 py-1.5 text-sm ${isDragging ? "relative z-10 border-primary/40 bg-white shadow-md" : "border-transparent hover:border-slate-200 hover:bg-slate-50"}`}
        >
            <button
                type="button"
                title={draggable ? `Drag to move ${column.label}` : "Clear the search to reorder"}
                aria-label={`Drag to move ${column.label}`}
                disabled={!draggable}
                className="cursor-grab touch-none rounded p-0.5 text-muted-foreground hover:bg-slate-100 hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
                {...attributes}
                {...listeners}
            >
                <GripVertical className="size-4" />
            </button>
            <Checkbox
                id={`lead-column-${column.key}`}
                checked
                disabled={locked}
                title={locked ? "At least one column must stay visible" : `Hide ${column.label}`}
                onCheckedChange={(checked) => checked === false && onHide()}
            />
            <label htmlFor={`lead-column-${column.key}`} className="flex-1 cursor-pointer truncate font-medium text-foreground">
                {column.label}
            </label>
            <span className="flex size-5 shrink-0 items-center justify-center rounded bg-primary/10 text-[11px] font-semibold text-primary" title={`Column ${position}`}>
                {position}
            </span>
        </div>
    );
}

function SectionTitle({ children, className = "" }) {
    return <p className={`px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground ${className}`}>{children}</p>;
}

function EmptyText({ children }) {
    return <p className="px-2 py-1.5 text-xs text-muted-foreground">{children}</p>;
}
