import {
    DndContext,
    PointerSensor,
    TouchSensor,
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
import { ChevronDown, ChevronRight, ChevronsDown, ChevronsUp, Columns3, EyeOff, GripVertical, Layers, PanelTop, Pin, PinOff, Search, SquareDashed, X } from 'lucide-react';
import { memo, useMemo, useRef, useState } from 'react';

import { useBuilder, useBuilderWidgetRegistry } from '@backend/contexts/BuilderContext';
import DynamicIcon from '@backend/helpers/DynamicIcon';

import { builderNodeLabel, isBuilderNodeHidden } from '../utils/builderNodeActions';

function BuilderNavigator({
    collapsedColumnKeys,
    collapsedSectionIds,
    darkMode = false,
    isPinned = false,
    width = 288,
    onWidthChange,
    onCollapseAll,
    onExpandAll,
    onClose,
    onPinnedChange,
    onToggleColumnCollapse,
    onToggleSectionCollapse,
}) {
    const {
        sections = [],
        saveToHistory,
        selectedColumnPath,
        selectedSection,
        selectedWidgetPath,
        selectColumnSettings,
        selectSectionSettings,
        selectWidgetSettings,
        setIsDirty,
        setSections,
    } = useBuilder();
    const [activeDragId, setActiveDragId] = useState(null);
    const [query, setQuery] = useState('');
    const resizeRef = useRef(null);
    const { getWidgetConfig } = useBuilderWidgetRegistry();
    const searchTerm = query.trim().toLocaleLowerCase();
    const visibleTree = useMemo(() => {
        const matches = (label) => String(label || '').toLocaleLowerCase().includes(searchTerm);
        return sections.map((section, sectionIndex) => {
            const sectionMatches = matches(builderNodeLabel(section, `Section ${sectionIndex + 1}`));
            const columns = (section.columns || []).map((column, columnIndex) => {
                const columnMatches = sectionMatches || matches(builderNodeLabel(column, `Column ${columnIndex + 1}`));
                const widgets = (column.widgets || []).filter((widget) => (
                    columnMatches || matches(builderNodeLabel(widget, getWidgetConfig(widget.type)?.label || widget.type)) || matches(widget.type)
                ));
                return { column, columnIndex, widgets, visible: columnMatches || widgets.length > 0 };
            }).filter((entry) => entry.visible);
            return { section, sectionIndex, columns, visible: sectionMatches || columns.length > 0 };
        }).filter((entry) => entry.visible);
    }, [sections, searchTerm, getWidgetConfig]);
    const resizeTo = (nextWidth) => onWidthChange?.(Math.min(440, Math.max(240, Math.round(nextWidth))));
    const headerActionClass = `flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default disabled:opacity-30 ${darkMode ? 'text-gray-400 hover:bg-gray-800 hover:text-gray-100' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'}`;

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 5 } })
    );

    const collapsedSet = useMemo(
        () => new Set(collapsedSectionIds || []),
        [collapsedSectionIds]
    );
    const collapsedColumnSet = useMemo(
        () => new Set(collapsedColumnKeys || []),
        [collapsedColumnKeys]
    );

    const findByAttributes = (attributes) => {
        const entries = Object.entries(attributes).filter(([, value]) => value !== null && value !== undefined);
        const selector = entries.map(([name]) => `[${name}]`).join('');

        return Array.from(document.querySelectorAll(selector)).find((element) => (
            entries.every(([name, value]) => element.getAttribute(name) === String(value))
        ));
    };

    const scrollToCanvasTarget = ({ sectionId, columnId = null, widgetId = null }) => {
        const resolvers = [];

        if (widgetId && columnId) {
            resolvers.push(() => findByAttributes({
                'data-widget-section': sectionId,
                'data-widget-column': columnId,
                'data-widget-id': widgetId,
            }));
        }

        if (columnId) {
            resolvers.push(() => findByAttributes({
                'data-column-section': sectionId,
                'data-column-id': columnId,
            }));
        }

        resolvers.push(() => findByAttributes({ 'data-section-shell': sectionId }));

        window.requestAnimationFrame(() => {
            const target = resolvers
                .map((resolve) => resolve())
                .find(Boolean);

            target?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        });
    };

    const selectSection = (sectionId) => {
        selectSectionSettings(sectionId);
        scrollToCanvasTarget({ sectionId });
    };

    const selectColumn = (sectionId, columnId) => {
        selectColumnSettings({ sectionId, columnId });
        scrollToCanvasTarget({ sectionId, columnId });
    };

    const selectWidget = (sectionId, columnId, widgetId) => {
        selectWidgetSettings({ sectionId, columnId, widgetId });
        scrollToCanvasTarget({ sectionId, columnId, widgetId });
    };

    const itemClass = (active) => `flex w-full items-center gap-1 rounded px-2 py-1 text-left text-xs transition ${
        active
            ? darkMode ? 'bg-blue-600/25 text-blue-300' : 'bg-blue-50 text-blue-700'
            : darkMode ? 'text-gray-300 hover:bg-gray-800' : 'text-gray-600 hover:bg-gray-100'
    }`;
    const shellClass = isPinned
        ? `builder-dark-sidebar sticky top-0 z-30 flex h-full shrink-0 flex-col border-r pb-15 ${darkMode ? 'border-gray-800 bg-gray-900 text-gray-100' : 'border-gray-200 bg-white text-gray-800'}`
        : `fixed left-0 top-12 z-50 flex h-[calc(100vh-3rem)] flex-col border-r shadow-2xl builder-navigator-drawer ${darkMode ? 'border-gray-800 bg-gray-900 text-gray-100' : 'border-gray-200 bg-white text-gray-800'}`;

    const handleDragEnd = ({ active, over }) => {
        setActiveDragId(null);
        if (searchTerm || !over || active.id === over.id) return;

        const activeData = active.data.current;
        const overData = over.data.current;
        if (!activeData || !overData || activeData.type !== overData.type) return;

        if (activeData.type === 'section') {
            const oldIndex = sections.findIndex((section) => section.id === activeData.sectionId);
            const newIndex = sections.findIndex((section) => section.id === overData.sectionId);
            if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;

            saveToHistory();
            setSections((prev) => arrayMove(prev, oldIndex, newIndex));
            setIsDirty(true);
            return;
        }

        if (activeData.type === 'column') {
            if (activeData.sectionId !== overData.sectionId) return;

            saveToHistory();
            setSections((prev) => prev.map((section) => {
                if (section.id !== activeData.sectionId) return section;
                const oldIndex = (section.columns || []).findIndex((column) => column.id === activeData.columnId);
                const newIndex = (section.columns || []).findIndex((column) => column.id === overData.columnId);
                if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return section;
                return {
                    ...section,
                    columns: arrayMove(section.columns || [], oldIndex, newIndex),
                };
            }));
            setIsDirty(true);
            return;
        }

        if (activeData.type === 'widget') {
            saveToHistory();
            setSections((prev) => {
                const next = prev.map((section) => ({
                    ...section,
                    columns: (section.columns || []).map((column) => ({
                        ...column,
                        widgets: [...(column.widgets || [])],
                    })),
                }));

                const sourceSection = next.find((section) => section.id === activeData.sectionId);
                const targetSection = next.find((section) => section.id === overData.sectionId);
                const sourceColumn = sourceSection?.columns?.find((column) => column.id === activeData.columnId);
                const targetColumn = targetSection?.columns?.find((column) => column.id === overData.columnId);

                if (!sourceColumn || !targetColumn) return prev;

                const oldIndex = sourceColumn.widgets.findIndex((widget) => widget.id === activeData.widgetId);
                const newIndex = targetColumn.widgets.findIndex((widget) => widget.id === overData.widgetId);
                if (oldIndex < 0 || newIndex < 0) return prev;

                if (sourceColumn.id === targetColumn.id) {
                    if (oldIndex === newIndex) return prev;
                    sourceColumn.widgets = arrayMove(sourceColumn.widgets, oldIndex, newIndex);
                    return next;
                }

                const [movedWidget] = sourceColumn.widgets.splice(oldIndex, 1);
                targetColumn.widgets.splice(newIndex, 0, movedWidget);
                return next;
            });
            setIsDirty(true);
        }
    };

    return (
        <aside className={shellClass} style={{ width, maxWidth: '80vw' }} aria-label="Navigator">
            {!isPinned && (
                <style>
                    {`
                    @keyframes builderNavigatorSlideIn {
                        from { transform: translateX(-100%); }
                        to { transform: translateX(0); }
                    }
                    .builder-navigator-drawer {
                        animation: builderNavigatorSlideIn 160ms ease-out;
                    }
                    `}
                </style>
            )}
            <div className={`flex shrink-0 items-center justify-between gap-2 border-b px-2 py-2.5 ${darkMode ? 'border-gray-800' : 'border-gray-200'}`}>
                <div className="flex min-w-0 items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0 text-blue-500" />
                    <span className="truncate text-sm font-semibold">Navigator</span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                    <button type="button" title="Collapse all sections and columns" aria-label="Collapse all" disabled={!sections.length || Boolean(searchTerm)} onClick={onCollapseAll} className={headerActionClass}>
                        <ChevronsUp className="h-4 w-4" />
                    </button>
                    <button type="button" title="Expand all sections and columns" aria-label="Expand all" disabled={!sections.length || Boolean(searchTerm)} onClick={onExpandAll} className={headerActionClass}>
                        <ChevronsDown className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onPinnedChange?.(!isPinned)}
                        className={`${headerActionClass} ${isPinned ? 'bg-blue-500/10 text-blue-500' : ''}`}
                        title={isPinned ? 'Unpin navigator' : 'Pin navigator'}
                    >
                        {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className={headerActionClass}
                        title="Close navigator"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </div>

            <div className={`shrink-0 border-b p-2 ${darkMode ? 'border-gray-800' : 'border-gray-200'}`}>
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-2 h-4 w-4 text-gray-400" />
                    <input type="search" aria-label="Search navigator" title="Find sections, columns, or widgets" placeholder="Search navigator..." value={query} onChange={(event) => setQuery(event.target.value)} className={`w-full rounded-md border py-1.5 pl-8 pr-2 text-xs outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-gray-50/60 focus:bg-white'}`} />
                </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2 scrollbar-hide">
                {visibleTree.length === 0 ? (
                    <div className={`px-2 py-8 text-center text-xs ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                        {searchTerm ? 'No matching sections, columns, or widgets' : 'No sections yet'}
                    </div>
                ) : (
                    <DndContext
                        sensors={searchTerm ? [] : sensors}
                        collisionDetection={closestCenter}
                        onDragStart={({ active }) => setActiveDragId(active.id)}
                        onDragCancel={() => setActiveDragId(null)}
                        onDragEnd={handleDragEnd}
                    >
                        <SortableContext
                            items={visibleTree.map(({ section }) => `nav-section-${section.id}`)}
                            strategy={verticalListSortingStrategy}
                        >
                            {visibleTree.map(({ section, sectionIndex, columns }) => {
                                const isCollapsed = !searchTerm && collapsedSet.has(section.id);
                                const sectionActive = selectedSection === section.id && !selectedColumnPath && !selectedWidgetPath;

                                return (
                                    <NavigatorSection
                                        key={section.id}
                                        activeDragId={activeDragId}
                                        darkMode={darkMode}
                                        isActive={sectionActive}
                                        isCollapsed={isCollapsed}
                                        isSearching={Boolean(searchTerm)}
                                        itemClass={itemClass}
                                        onSelect={() => selectSection(section.id)}
                                        onToggleCollapse={() => onToggleSectionCollapse?.(section.id)}
                                        section={section}
                                        sectionIndex={sectionIndex}
                                    >
                                        {!isCollapsed && (
                                            <div className="ml-4 mt-1 space-y-1">
                                                <SortableContext
                                                    items={columns.map(({ column }) => `nav-column-${section.id}-${column.id}`)}
                                                    strategy={verticalListSortingStrategy}
                                                >
                                                    {columns.map(({ column, columnIndex, widgets }) => {
                                                        const columnKey = `${section.id}:${column.id}`;
                                                        const isColumnCollapsed = !searchTerm && collapsedColumnSet.has(columnKey);
                                                        const columnActive =
                                                            selectedColumnPath?.sectionId === section.id &&
                                                            selectedColumnPath?.columnId === column.id;

                                                        return (
                                                            <NavigatorColumn
                                                                key={column.id}
                                                                activeDragId={activeDragId}
                                                                column={column}
                                                                columnIndex={columnIndex}
                                                                darkMode={darkMode}
                                                                isActive={columnActive}
                                                                isCollapsed={isColumnCollapsed}
                                                                isSearching={Boolean(searchTerm)}
                                                                itemClass={itemClass}
                                                                onSelect={() => selectColumn(section.id, column.id)}
                                                                onToggleCollapse={() => onToggleColumnCollapse?.(section.id, column.id)}
                                                                sectionId={section.id}
                                                            >
                                                                {!isColumnCollapsed && <div className="ml-4 mt-1 space-y-1">
                                                                    <SortableContext
                                                                        items={widgets.map((widget) => `nav-widget-${section.id}-${column.id}-${widget.id}`)}
                                                                        strategy={verticalListSortingStrategy}
                                                                    >
                                                                        {widgets.map((widget) => {
                                                                            const widgetActive =
                                                                                selectedWidgetPath?.sectionId === section.id &&
                                                                                selectedWidgetPath?.columnId === column.id &&
                                                                                selectedWidgetPath?.widgetId === widget.id;

                                                                            return (
                                                                                <NavigatorWidget
                                                                                    key={widget.id}
                                                                                    activeDragId={activeDragId}
                                                                                    columnId={column.id}
                                                                                    darkMode={darkMode}
                                                                                    isActive={widgetActive}
                                                                                    itemClass={itemClass}
                                                                                    onSelect={() => selectWidget(section.id, column.id, widget.id)}
                                                                                    sectionId={section.id}
                                                                                    widget={widget}
                                                                                />
                                                                            );
                                                                        })}
                                                                    </SortableContext>

                                                                    {widgets.length === 0 && (
                                                                        <div className={`flex items-center gap-1 px-2 py-1 text-xs ${darkMode ? 'text-gray-600' : 'text-gray-400'}`}>
                                                                            <SquareDashed className="h-3.5 w-3.5" />
                                                                            Empty
                                                                        </div>
                                                                    )}
                                                                </div>}
                                                            </NavigatorColumn>
                                                        );
                                                    })}
                                                </SortableContext>
                                            </div>
                                        )}
                                    </NavigatorSection>
                                );
                            })}
                        </SortableContext>
                    </DndContext>
                )}
            </div>
            <div
                role="separator"
                tabIndex={0}
                aria-label="Resize navigator"
                aria-orientation="vertical"
                aria-valuemin={240}
                aria-valuemax={440}
                aria-valuenow={width}
                title="Drag to resize navigator. Use arrow keys to adjust."
                className="absolute inset-y-0 -right-1 z-50 w-2 touch-none cursor-col-resize hover:bg-blue-500/30 focus-visible:bg-blue-500/30 focus-visible:outline-none"
                onPointerDown={(event) => { event.preventDefault(); resizeRef.current = { x: event.clientX, width }; event.currentTarget.setPointerCapture(event.pointerId); }}
                onPointerMove={(event) => { if (resizeRef.current) resizeTo(resizeRef.current.width + event.clientX - resizeRef.current.x); }}
                onPointerUp={() => { resizeRef.current = null; }}
                onPointerCancel={() => { resizeRef.current = null; }}
                onLostPointerCapture={() => { resizeRef.current = null; }}
                onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                    event.preventDefault();
                    resizeTo(event.key === 'Home' ? 240 : event.key === 'End' ? 440 : width + (event.key === 'ArrowRight' ? 16 : -16));
                }}
            />
        </aside>
    );
}

function SortableTreeRow({ children, data, id }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id,
        data,
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.55 : 1,
        position: 'relative',
        zIndex: isDragging ? 20 : 'auto',
    };

    return children({ attributes, listeners, setNodeRef, style });
}

function DragHandle({ attributes, listeners }) {
    return (
        <button
            type="button"
            {...attributes}
            {...listeners}
            className="shrink-0 rounded p-0.5 cursor-move hover:bg-black/5"
            title="Drag to reorder"
        >
            <GripVertical className="h-3.5 w-3.5" />
        </button>
    );
}

function NavigatorSection({ activeDragId, children, isActive, isCollapsed, isSearching, itemClass, onSelect, onToggleCollapse, section, sectionIndex }) {
    const id = `nav-section-${section.id}`;

    return (
        <SortableTreeRow id={id} data={{ type: 'section', sectionId: section.id }}>
            {({ attributes, listeners, setNodeRef, style }) => (
                <div ref={setNodeRef} style={style} className={`mb-1 ${activeDragId === id ? 'pointer-events-none' : ''}`}>
                    <div className={itemClass(isActive)}>
                        <DragHandle attributes={attributes} listeners={listeners} />
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            disabled={isSearching}
                            className="rounded p-0.5 hover:bg-black/5"
                            title={isCollapsed ? 'Expand section' : 'Collapse section'}
                        >
                            {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                        <button
                            type="button"
                            onClick={onSelect}
                            className="flex min-w-0 flex-1 items-center gap-1 text-left"
                            title={`Select ${builderNodeLabel(section, `Section ${sectionIndex + 1}`)}`}
                        >
                            <PanelTop className="h-3.5 w-3.5 shrink-0" />
                            <span className={`truncate ${isBuilderNodeHidden(section) ? 'opacity-50' : ''}`}>{builderNodeLabel(section, `Section ${sectionIndex + 1}`)}</span>
                            {isBuilderNodeHidden(section) && <EyeOff className="h-3 w-3 shrink-0" aria-label="Hidden section" />}
                        </button>
                    </div>
                    {children}
                </div>
            )}
        </SortableTreeRow>
    );
}

function NavigatorColumn({ activeDragId, children, column, columnIndex, isActive, isCollapsed, isSearching, itemClass, onSelect, onToggleCollapse, sectionId }) {
    const id = `nav-column-${sectionId}-${column.id}`;

    return (
        <SortableTreeRow id={id} data={{ type: 'column', sectionId, columnId: column.id }}>
            {({ attributes, listeners, setNodeRef, style }) => (
                <div ref={setNodeRef} style={style} className={activeDragId === id ? 'pointer-events-none' : ''}>
                    <div className={itemClass(isActive)}>
                        <DragHandle attributes={attributes} listeners={listeners} />
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            disabled={isSearching}
                            className="rounded p-0.5 hover:bg-black/5"
                            title={isCollapsed ? 'Expand column' : 'Collapse column'}
                        >
                            {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                        <button
                            type="button"
                            onClick={onSelect}
                            className="flex min-w-0 flex-1 items-center gap-1 text-left"
                            title={`Select ${builderNodeLabel(column, `Column ${columnIndex + 1}`)}`}
                        >
                            <Columns3 className="h-3.5 w-3.5 shrink-0" />
                            <span className={`truncate ${isBuilderNodeHidden(column) ? 'opacity-50' : ''}`}>{builderNodeLabel(column, `Column ${columnIndex + 1}`)}</span>
                            {isBuilderNodeHidden(column) && <EyeOff className="h-3 w-3 shrink-0" aria-label="Hidden column" />}
                        </button>
                    </div>
                    {children}
                </div>
            )}
        </SortableTreeRow>
    );
}

function NavigatorWidget({ activeDragId, columnId, isActive, itemClass, onSelect, sectionId, widget }) {
    const { getWidgetConfig } = useBuilderWidgetRegistry();
    const widgetConfig = getWidgetConfig(widget.type);
    const label = builderNodeLabel(widget, widgetConfig?.label || widget.type);
    const id = `nav-widget-${sectionId}-${columnId}-${widget.id}`;

    return (
        <SortableTreeRow id={id} data={{ type: 'widget', sectionId, columnId, widgetId: widget.id }}>
            {({ attributes, listeners, setNodeRef, style }) => (
                <div ref={setNodeRef} style={style} className={activeDragId === id ? 'pointer-events-none' : ''}>
                    <div className={itemClass(isActive)}>
                        <DragHandle attributes={attributes} listeners={listeners} />
                        <button
                            type="button"
                            onClick={onSelect}
                            className="flex min-w-0 flex-1 items-center gap-1 text-left"
                            title={`Select ${label}`}
                        >
                            <DynamicIcon name={widgetConfig?.icon || 'Box'} className="h-3.5 w-3.5 shrink-0" />
                            <span className={`truncate ${isBuilderNodeHidden(widget) ? 'opacity-50' : ''}`}>{label}</span>
                            {isBuilderNodeHidden(widget) && <EyeOff className="h-3 w-3 shrink-0" aria-label="Hidden widget" />}
                        </button>
                    </div>
                </div>
            )}
        </SortableTreeRow>
    );
}

export default memo(BuilderNavigator);
