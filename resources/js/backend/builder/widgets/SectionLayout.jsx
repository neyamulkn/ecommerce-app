import { DndContext, closestCenter, useDroppable } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, verticalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, EyeOff, GripVertical, Settings, Trash2 } from 'lucide-react';

import {
    getRuntimeAddonPackages,
    getRuntimeGlobalThemePackages,
    getRuntimeModulePackages,
    getRuntimeModuleThemePackages,
} from '@/package-loader/packageRegistry';

import { deepClone } from '@backend/builder/utils/clone';
import { useBuilder } from '@backend/contexts/BuilderContext';

import CoreBanner from './Banner';
import CustomCss from './helpers/CustomCss';
import CoreImageContent from './ImageContent';

const modules = {
    ...import.meta.glob('@frontend/widgets/*.jsx', { eager: true }),
    ...import.meta.glob('@backend/builder/widgets/*.jsx', { eager: true }),
};
const widgetSectionMap = {};
for (const path in modules) {
    const name = path.split('/').pop().replace('.jsx', '');
    if (name !== 'SectionLayout') {
        widgetSectionMap[name] = modules[path].default;
    }
}
if (!widgetSectionMap.Banner) {
    widgetSectionMap.Banner = CoreBanner;
}
widgetSectionMap.ImageContent ||= CoreImageContent;
for (const definition of [
    ...getRuntimeModulePackages(),
    ...getRuntimeAddonPackages(),
    ...getRuntimeGlobalThemePackages(),
    ...getRuntimeModuleThemePackages(),
]) {
    // Merge all three instead of `a || b || c`: an empty-but-present backendSections
    // object is truthy and would otherwise mask a non-empty frontendSections/sections,
    // dropping every section a module only defines on the frontend side.
    Object.assign(
        widgetSectionMap,
        definition.sections || {},
        definition.frontendSections || {},
        definition.backendSections || {},
    );
}

const makeId = (prefix = 'id') => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;

function getDefaultColumns(count = 2) {
    return Array.from({ length: count }).map((_, index) => ({
        id: `column-${index + 1}-${Math.floor(Math.random() * 1000000)}`,
        width: '1fr',
        widgets: [],
    }));
}

function SectionColumn({ section, column, columns, onDeleteColumn, onWidgetDrop, onToggleWidgetStatus, persistColumns, selectedWidgetPath, setSelectedWidgetPath, deviceType }) {
    const { setSelectedSection } = useBuilder();
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
        id: column.id,
        data: { type: 'column', columnId: column.id },
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    };

    const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `column-drop-${column.id}` });

    return (
        <div ref={setNodeRef} style={style} className="border border-dashed border-gray-300 rounded-md min-h-35 bg-white/70">
            <div className="flex items-center justify-between p-2 border-b bg-gray-50">
                <button {...attributes} {...listeners} className="p-1 rounded hover:bg-gray-100 cursor-move">
                    <GripVertical className="w-4 h-4 text-gray-600" />
                </button>
                <div className="text-xs text-gray-500">{column.width || '1fr'}</div>
                <button onClick={onDeleteColumn} className="p-1 rounded hover:bg-red-50 text-red-500" title="Remove column">
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>

            <div
                ref={setDropRef}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onWidgetDrop(e, column.id)}
                className={`p-2 min-h-25 ${isOver ? 'bg-blue-50' : ''}`}
            >
                <SortableContext items={column.widgets.map((widget) => widget.id)} strategy={verticalListSortingStrategy}>
                    {column.widgets.length === 0 && (
                        <div className="text-xs text-gray-400 text-center py-6 border border-dashed rounded">Drop widgets here</div>
                    )}
                    {column.widgets.map((widget) => (
                        <ColumnWidget
                            key={widget.id}
                            columnId={column.id}
                            widget={widget}
                            deviceType={deviceType}
                            onSelect={() => {
                                setSelectedSection(section.id);
                                setSelectedWidgetPath({ sectionId: section.id, columnId: column.id, widgetId: widget.id });
                            }}
                            onDelete={() => {
                                const nextColumns = columns.map((col) => {
                                    if (col.id !== column.id) return col;
                                    return {
                                        ...col,
                                        widgets: (col.widgets || []).filter((w) => w.id !== widget.id),
                                    };
                                });
                                if (selectedWidgetPath?.widgetId === widget.id) {
                                    setSelectedWidgetPath(null);
                                }
                                persistColumns(nextColumns);
                            }}
                            onToggleStatus={() => onToggleWidgetStatus(column.id, widget.id)}
                        />
                    ))}
                </SortableContext>
            </div>
        </div>
    );
}

function ColumnWidget({ columnId, widget, deviceType, onSelect, onDelete, onToggleStatus }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: widget.id,
        data: { type: 'widget', columnId, widgetId: widget.id },
    });

    const Component = widgetSectionMap[widget.type];
    const isInactive = widget.isActive === false;

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
    };

    return (
        <div ref={setNodeRef} style={style} className={`mb-2 border rounded bg-white shadow-sm ${isInactive ? 'opacity-60' : ''}`}>
            <div className="flex items-center justify-between px-2 py-1 border-b bg-gray-50">
                <div className="flex items-center gap-1">
                    <button {...attributes} {...listeners} className="p-1 rounded hover:bg-gray-100 cursor-move">
                        <GripVertical className="w-4 h-4 text-gray-600" />
                    </button>
                    <span className="text-xs font-medium text-gray-700">{widget.type}</span>
                    {isInactive && <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">Inactive</span>}
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={onSelect} className="p-1 rounded hover:bg-blue-50" title="Widget settings">
                        <Settings className="w-4 h-4 text-blue-600" />
                    </button>
                    <button onClick={onToggleStatus} className="p-1 rounded hover:bg-gray-100" title={isInactive ? 'Show widget' : 'Hide widget'}>
                        {isInactive ? <EyeOff className="w-4 h-4 text-gray-500" /> : <Eye className="w-4 h-4 text-gray-700" />}
                    </button>
                    <button onClick={onDelete} className="p-1 rounded hover:bg-red-50" title="Remove widget">
                        <Trash2 className="w-4 h-4 text-red-600" />
                    </button>
                </div>
            </div>
            <div className="pointer-events-none">
                {Component ? (
                    <CustomCss
                        sectionId={`widget-${widget.id}`}
                        settings={widget.settings || {}}
                        deviceType={deviceType}
                        disableContentPointerEvents
                    >
                        <Component data={widget.content || {}} settings={widget.settings || {}} deviceType={deviceType} />
                    </CustomCss>
                ) : (
                    <div className="p-3 text-xs text-gray-500">Component not found: {widget.type}</div>
                )}
            </div>
        </div>
    );
}

export default function SectionLayout({ data = {} }) {
    const { draggedWidget, setDraggedWidget, updateSection, setSelectedWidgetPath, selectedWidgetPath, setIsDirty, deviceType } = useBuilder();

    const layout = data.layout || { columns: 2, width: '100%', gap: 15 };
    const columns = Array.isArray(data.columns) && data.columns.length > 0 ? data.columns : getDefaultColumns(Number(layout.columns) || 2);

    const findColumnIndex = (columnId) => columns.findIndex((column) => column.id === columnId);

    const persistColumns = (nextColumns) => {
        const nextContent = {
            ...(data || {}),
            layout: { ...layout, columns: nextColumns.length },
            columns: nextColumns,
        };
        delete nextContent.__sectionId;

        updateSection(data.__sectionId, {
            content: nextContent,
        });
        setIsDirty(true);
    };

    const onWidgetDrop = (e, targetColumnId) => {
        e.preventDefault();
        if (!draggedWidget) return;

        const targetIndex = findColumnIndex(targetColumnId);
        if (targetIndex < 0) return;

        const nextColumns = columns.map((column) => ({ ...column, widgets: [...(column.widgets || [])] }));
        nextColumns[targetIndex].widgets.push({
            id: makeId('widget'),
            type: draggedWidget.type,
            source: draggedWidget.source || 'core',
            moduleKey: draggedWidget.moduleKey || 'core',
            addonKey: draggedWidget.addonKey || '',
            isActive: true,
            content: deepClone(draggedWidget.defaultContent || {}),
            settings: deepClone(draggedWidget.defaultSettings || {}),
        });

        persistColumns(nextColumns);
        setDraggedWidget(null);
    };

    const onToggleWidgetStatus = (columnId, widgetId) => {
        const nextColumns = columns.map((column) => {
            if (column.id !== columnId) return column;

            return {
                ...column,
                widgets: (column.widgets || []).map((widget) => {
                    if (widget.id !== widgetId) return widget;

                    return {
                        ...widget,
                        isActive: widget.isActive === false,
                    };
                }),
            };
        });

        persistColumns(nextColumns);
    };

    const onDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const activeType = active?.data?.current?.type;
        const overType = over?.data?.current?.type;

        if (activeType === 'column' && overType === 'column') {
            const oldIndex = columns.findIndex((column) => column.id === active.id);
            const newIndex = columns.findIndex((column) => column.id === over.id);
            if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex) {
                persistColumns(arrayMove(columns, oldIndex, newIndex));
            }
            return;
        }

        if (activeType === 'widget') {
            const sourceColumnId = active?.data?.current?.columnId;
            const sourceColumnIndex = findColumnIndex(sourceColumnId);
            if (sourceColumnIndex < 0) return;

            const nextColumns = columns.map((column) => ({ ...column, widgets: [...(column.widgets || [])] }));
            const sourceWidgets = nextColumns[sourceColumnIndex].widgets;
            const sourceWidgetIndex = sourceWidgets.findIndex((widget) => widget.id === active.id);
            if (sourceWidgetIndex < 0) return;

            const [movedWidget] = sourceWidgets.splice(sourceWidgetIndex, 1);

            let targetColumnId = over?.data?.current?.columnId;
            if (!targetColumnId && String(over.id).startsWith('column-drop-')) {
                targetColumnId = String(over.id).replace('column-drop-', '');
            }
            if (!targetColumnId && overType === 'column') {
                targetColumnId = over.id;
            }
            if (!targetColumnId) {
                sourceWidgets.splice(sourceWidgetIndex, 0, movedWidget);
                return;
            }

            const targetColumnIndex = findColumnIndex(targetColumnId);
            if (targetColumnIndex < 0) return;

            const targetWidgets = nextColumns[targetColumnIndex].widgets;
            const overWidgetIndex = targetWidgets.findIndex((widget) => widget.id === over.id);
            const insertIndex = overWidgetIndex >= 0 ? overWidgetIndex : targetWidgets.length;

            targetWidgets.splice(insertIndex, 0, movedWidget);
            persistColumns(nextColumns);
        }
    };

    return (
        <section style={{ width: layout.width || '100%' }}>
            <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={columns.map((column) => column.id)} strategy={horizontalListSortingStrategy}>
                    <div
                        className="grid"
                        style={{
                            gap: Number(layout.gap) || 15,
                            gridTemplateColumns: columns.map((column) => column.width || '1fr').join(' '),
                        }}
                    >
                        {columns.map((column) => (
                            <SectionColumn
                                key={column.id}
                                section={{ id: data.__sectionId }}
                                column={column}
                                columns={columns}
                                deviceType={deviceType}
                                persistColumns={persistColumns}
                                selectedWidgetPath={selectedWidgetPath}
                                setSelectedWidgetPath={setSelectedWidgetPath}
                                onDeleteColumn={() => {
                                    if (columns.length <= 1) return;
                                    const nextColumns = columns.filter((item) => item.id !== column.id);
                                    if (selectedWidgetPath?.columnId === column.id) {
                                        setSelectedWidgetPath(null);
                                    }
                                    persistColumns(nextColumns);
                                }}
                                onWidgetDrop={onWidgetDrop}
                                onToggleWidgetStatus={onToggleWidgetStatus}
                            />
                        ))}
                    </div>
                </SortableContext>
            </DndContext>
        </section>
    );
}
