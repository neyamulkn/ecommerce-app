import {
    DndContext,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    SortableContext,
    arrayMove,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
    ChevronDown,
    ChevronUp,
    GripVertical,
    Plus,
    Trash2,
} from 'lucide-react';
import { useId, useState } from 'react';

export default function RepeaterControl({
    title,
    itemLabel = 'Item',
    items = [],
    onChange,
    createItem = () => ({}),
    getItemLabel,
    addLabel,
    addButtonPosition = 'auto',
    maxItems = Infinity,
    emptyMessage,
    children,
    defaultOpenIndex = 0,
    fixedItems = false,
}) {
    const instanceId = useId().replace(/:/g, '');
    const [openIndex, setOpenIndex] = useState(defaultOpenIndex);
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    );
    const safeItems = Array.isArray(items) ? items : [];
    const sortableIds = safeItems.map((_, index) => `${instanceId}-${index}`);

    const addItem = () => {
        if (safeItems.length >= maxItems) return;
        const item = typeof createItem === 'function'
            ? createItem(safeItems.length)
            : { ...(createItem || {}) };
        const nextItems = [...safeItems, item];

        onChange?.(nextItems);
        setOpenIndex(nextItems.length - 1);
    };

    const removeItem = (index) => {
        const nextItems = safeItems.filter((_, itemIndex) => itemIndex !== index);

        onChange?.(nextItems);
        setOpenIndex((current) => {
            if (current === index) return -1;
            if (current > index) return current - 1;
            return current;
        });
    };

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id) return;

        const oldIndex = sortableIds.indexOf(String(active.id));
        const newIndex = sortableIds.indexOf(String(over.id));

        if (oldIndex < 0 || newIndex < 0) return;

        onChange?.(arrayMove(safeItems, oldIndex, newIndex));
        setOpenIndex((current) => {
            if (current === oldIndex) return newIndex;
            if (oldIndex < current && current <= newIndex) return current - 1;
            if (newIndex <= current && current < oldIndex) return current + 1;
            return current;
        });
    };

    const resolveLabel = (item, index) => {
        const customLabel = getItemLabel?.(item, index);

        return customLabel
            || item?.title
            || item?.name
            || item?.label
            || item?.question
            || item?.value
            || `${itemLabel} ${index + 1}`;
    };

    return (
        <div className="space-y-3">
            {title ? (
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-gray-800">{title}</p>
                        <p className="text-xs text-gray-500">
                            {safeItems.length} item{safeItems.length === 1 ? '' : 's'}
                        </p>
                    </div>
                    {!fixedItems && addButtonPosition !== 'bottom' ? <button
                        type="button"
                        disabled={safeItems.length >= maxItems}
                        title={safeItems.length >= maxItems ? `Maximum ${maxItems} items` : undefined}
                        onClick={addItem}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Plus size={14} />
                        {addLabel || `Add ${itemLabel}`}
                    </button> : null}
                </div>
            ) : null}

            <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
            >
                <SortableContext
                    items={sortableIds}
                    strategy={verticalListSortingStrategy}
                >
                    <div className="space-y-2">
                        {safeItems.map((item, index) => {
                            const expanded = openIndex === index;

                            return (
                                <SortableRepeaterItem
                                    key={sortableIds[index]}
                                    id={sortableIds[index]}
                                >
                                    {(dragHandleProps) => (
                                        <div className="overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                                            <div className="flex items-center gap-2 px-2.5 py-2">
                                                <button
                                                    type="button"
                                                    {...dragHandleProps}
                                                    title={`Reorder ${itemLabel}`}
                                                    aria-label={`Reorder ${itemLabel} ${index + 1}`}
                                                    style={{ touchAction: 'none' }}
                                                    className="cursor-grab rounded p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600 active:cursor-grabbing"
                                                >
                                                    <GripVertical size={16} />
                                                </button>

                                                {fixedItems && !children ? (
                                                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-700">
                                                        {resolveLabel(item, index)}
                                                    </span>
                                                ) : <button
                                                    type="button"
                                                    onClick={() => setOpenIndex(expanded ? -1 : index)}
                                                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                                                    aria-expanded={expanded}
                                                >
                                                    <span className="truncate text-sm font-medium text-gray-700">
                                                        {resolveLabel(item, index)}
                                                    </span>
                                                    {expanded
                                                        ? <ChevronUp size={16} className="shrink-0 text-gray-500" />
                                                        : <ChevronDown size={16} className="shrink-0 text-gray-500" />}
                                                </button>}

                                                {!fixedItems ? <button
                                                    type="button"
                                                    onClick={() => removeItem(index)}
                                                    title={`Delete ${itemLabel}`}
                                                    aria-label={`Delete ${itemLabel} ${index + 1}`}
                                                    className="rounded p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                                                >
                                                    <Trash2 size={15} />
                                                </button> : null}
                                            </div>

                                            {expanded && children ? (
                                                <div className="space-y-3 border-t border-gray-200 bg-white p-3">
                                                    {children?.(item, index)}
                                                </div>
                                            ) : null}
                                        </div>
                                    )}
                                </SortableRepeaterItem>
                            );
                        })}
                    </div>
                </SortableContext>
            </DndContext>

            {safeItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500">
                    {emptyMessage || `No ${itemLabel.toLowerCase()} items yet.`}
                </div>
            ) : null}

            {!fixedItems && (!title || addButtonPosition === 'bottom') ? (
                <button
                    type="button"
                    disabled={safeItems.length >= maxItems}
                    title={safeItems.length >= maxItems ? `Maximum ${maxItems} items` : undefined}
                    onClick={addItem}
                    className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Plus size={16} />
                    {addLabel || `Add ${itemLabel}`}
                </button>
            ) : null}
        </div>
    );
}

function SortableRepeaterItem({ id, children }) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id });

    return (
        <div
            ref={setNodeRef}
            style={{
                transform: CSS.Transform.toString(transform),
                transition,
                opacity: isDragging ? 0.8 : 1,
            }}
            className={isDragging ? 'rounded-lg ring-2 ring-blue-400/60' : ''}
        >
            {children({ ...attributes, ...listeners })}
        </div>
    );
}
