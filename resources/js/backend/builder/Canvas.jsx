import { DndContext, DragOverlay, useSensor, useSensors, PointerSensor, TouchSensor, closestCorners } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, horizontalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useBuilder, useBuilderWidgetRegistry } from '@backend/contexts/BuilderContext';

import BackgroundMediaLayer from './canvas/components/BackgroundMediaLayer';
import ColumnCard from './canvas/components/ColumnCard';
import HoverStyle from './canvas/components/HoverStyle';
import SectionCard from './canvas/components/SectionCard';
import SectionLayoutPicker from './canvas/components/SectionLayoutPicker';
import WidgetCard from './canvas/components/WidgetCard';
import useCanvasAnimations from './canvas/hooks/useCanvasAnimations';
import useCanvasDeviceStyle from './canvas/hooks/useCanvasDeviceStyle';
import useCanvasRenderData from './canvas/hooks/useCanvasRenderData';
import { createSection, createWidget, makeBuilderId, MAX_SECTION_COLUMNS } from './canvas/utils/builderFactory';
import { calculateInlineColumnInsertion, calculateNextColumnWidth, MIN_COLUMN_WIDTH_PERCENT, parsePercentWidth, resolveColumnRows } from './canvas/utils/layoutWidths';
import { resolveResponsiveValue as getResponsiveValue } from './canvas/utils/responsiveValue';
import { getBackgroundMotionClassName } from './widgets/helpers/BackgroundMotionLayer';
import { CustomCssStyle } from './widgets/helpers/CustomCss';
import { getCustomCssAttributes } from './widgets/helpers/customCssUtils';


export default function Canvas({ isPreview = false, entity = null }) {
    const { getWidgetConfig } = useBuilderWidgetRegistry();
    const {
        sections = [],
        setSections,
        saveToHistory,
        draggedWidget,
        activeDrag,
        setDraggedWidget,
        selectColumnSettings,
        selectSectionSettings,
        selectWidgetSettings,
        clearSelection,
        selectedSection,
        selectedColumnPath,
        selectedWidgetPath,
        deviceType,
        setIsDirty,
        setActiveDrag,
    } = useBuilder();
    const [activeDragData, setActiveDragData] = useState(null);
    const [nativeDropTarget, setNativeDropTarget] = useState(null);
    const [showSectionLayoutPicker, setShowSectionLayoutPicker] = useState(false);
    const [hoveredNode, setHoveredNode] = useState(null);
    const canvasScrollRef = useRef(null);
    const { recentlyAddedSectionIds, recentlyAddedColumnKeys } = useCanvasAnimations(sections);
    const { canvasStyle, deviceBodyStyle } = useCanvasDeviceStyle(deviceType);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
    );

    const findSectionIndex = (sectionId) => sections.findIndex((section) => section.id === sectionId);

    const resolveResponsiveValue = (value, fallback) => {
        return getResponsiveValue(value, deviceType, fallback);
    };

    const startColumnResize = (event, sectionId, columnIndex, edge = 'right') => {
        event.preventDefault();
        event.stopPropagation();

        const section = sections.find((item) => item.id === sectionId);
        if (!section) return;
        const columns = section.columns || [];
        if (columnIndex < 0 || columnIndex >= columns.length) return;

        const container = document.querySelector(`[data-section-container="${sectionId}"]`);
        const containerWidth = container?.clientWidth || 1;
        const minPercent = MIN_COLUMN_WIDTH_PERCENT;

        const rowWidths = columns.map((column) => resolveResponsiveValue(column.width, '100%'));
        const { normalizedWidths, rows } = resolveColumnRows(rowWidths);
        const currentRow = rows.find((row) => row.indexes.includes(columnIndex));
        const positionInRow = currentRow?.indexes.indexOf(columnIndex) ?? -1;
        const neighborIndex = edge === 'left'
            ? currentRow?.indexes[positionInRow - 1]
            : currentRow?.indexes[positionInRow + 1];

        const currentPercent = parsePercentWidth(normalizedWidths[columnIndex]);
        const hasNeighbor = Number.isInteger(neighborIndex);
        const neighborPercent = hasNeighbor
            ? parsePercentWidth(normalizedWidths[neighborIndex])
            : null;
        if (currentPercent === null || (hasNeighbor && neighborPercent === null)) return;

        const pairTotal = hasNeighbor ? currentPercent + neighborPercent : null;
        if (hasNeighbor && pairTotal < minPercent * 2) return;

        saveToHistory();

        document.body.style.userSelect = 'none';
        const startX = event.clientX;
        const startPercent = currentPercent;
        let rafId = null;
        let pendingWidths = null;

        const applyResize = () => {
            rafId = null;
            if (pendingWidths === null) return;

            const { current: nextCurrentPercent, neighbor: nextNeighborPercent } = pendingWidths;
            pendingWidths = null;

            setSections((prev) => prev.map((item) => {
                if (item.id !== sectionId) return item;
                return {
                    ...item,
                    columns: (item.columns || []).map((column, idx) => {
                        if (idx !== columnIndex && (!hasNeighbor || idx !== neighborIndex)) return column;
                        const current = column.width && typeof column.width === 'object'
                            ? column.width
                            : { desktop: column.width || '100%' };
                        const nextValue = idx === columnIndex
                            ? `${nextCurrentPercent.toFixed(2)}%`
                            : `${nextNeighborPercent.toFixed(2)}%`;
                        return {
                            ...column,
                            width: { ...current, [deviceType]: nextValue },
                        };
                    }),
                };
            }));
            setIsDirty(true);
        };

        const onMouseMove = (moveEvent) => {
            const deltaX = moveEvent.clientX - startX;
            const deltaPercent = (deltaX / containerWidth) * 100;
            const direction = edge === 'left' ? -1 : 1;
            const maxPercent = hasNeighbor ? pairTotal - minPercent : 100;
            const nextPercent = Math.max(minPercent, Math.min(
                maxPercent,
                startPercent + (direction * deltaPercent)
            ));

            pendingWidths = {
                current: nextPercent,
                neighbor: hasNeighbor ? pairTotal - nextPercent : null,
            };
            if (!rafId) {
                rafId = requestAnimationFrame(applyResize);
            }
        };

        const onMouseUp = () => {
            document.body.style.userSelect = 'auto';
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);

            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            if (pendingWidths !== null) {
                applyResize();
            }
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    };


    const addLayoutSection = (layoutPreset) => {
        const nextSection = createSection(layoutPreset?.widths);

        saveToHistory();
        setSections((prev) => [...prev, nextSection]);
        setIsDirty(true);
        setShowSectionLayoutPicker(false);

        window.requestAnimationFrame(() => {
            const target = document.querySelector(`[data-section-shell="${nextSection.id}"]`);
            const scrollContainer = target?.closest('[data-builder-canvas-scroll]');
            if (!target || !scrollContainer) return;

            const safeSpace = 32;
            const targetRect = target.getBoundingClientRect();
            const containerRect = scrollContainer.getBoundingClientRect();
            const targetTop = scrollContainer.scrollTop + targetRect.top - containerRect.top;
            const targetBottom = targetTop + targetRect.height;
            const visibleTop = scrollContainer.scrollTop + safeSpace;
            const visibleBottom = scrollContainer.scrollTop + scrollContainer.clientHeight - safeSpace;

            if (targetTop < visibleTop) {
                scrollContainer.scrollTo({
                    top: Math.max(0, targetTop - safeSpace),
                    behavior: 'smooth',
                });
            } else if (targetBottom > visibleBottom) {
                scrollContainer.scrollTo({
                    top: Math.max(0, targetBottom - scrollContainer.clientHeight + safeSpace),
                    behavior: 'smooth',
                });
            }
        });
    };

    const addWidgetToColumn = (sectionId, columnId, widget, insertIndex = null) => {
        if (!widget) return;

        saveToHistory();
        setSections((prev) => {
            const next = prev.map((section) => ({
                ...section,
                columns: (section.columns || []).map((column) => ({ ...column, widgets: [...(column.widgets || [])] })),
            }));

            const sectionIndex = next.findIndex((section) => section.id === sectionId);
            if (sectionIndex < 0) return prev;

            const columnIndex = next[sectionIndex].columns.findIndex((column) => column.id === columnId);
            if (columnIndex < 0) return prev;

            const widgets = next[sectionIndex].columns[columnIndex].widgets;
            const safeIndex = Number.isInteger(insertIndex)
                ? Math.max(0, Math.min(insertIndex, widgets.length))
                : widgets.length;

            widgets.splice(safeIndex, 0, createWidget(widget));
            return next;
        });

        setIsDirty(true);
    };

    const setNativeDropPosition = (sectionId, columnId, index) => {
        if (!activeDrag || !draggedWidget) return;
        setNativeDropTarget((prev) => {
            if (
                prev?.sectionId === sectionId &&
                prev?.columnId === columnId &&
                prev?.index === index
            ) {
                return prev;
            }

            return { sectionId, columnId, index };
        });
    };

    const handleWidgetNativeDrop = (event, sectionId, columnId, fallbackIndex = null) => {
        event.preventDefault();
        if (!draggedWidget) return;

        const resolvedIndex =
            nativeDropTarget?.sectionId === sectionId && nativeDropTarget?.columnId === columnId
                ? nativeDropTarget.index
                : fallbackIndex;

        addWidgetToColumn(sectionId, columnId, draggedWidget, resolvedIndex);
        setDraggedWidget(null);
        setActiveDrag(false);
        setNativeDropTarget(null);
    };

    const autoScrollDuringNativeDrag = (clientY) => {
        const edgeThreshold = 80;
        const maxStep = 24;
        const container = canvasScrollRef.current;

        if (container && container.scrollHeight > container.clientHeight) {
            const rect = container.getBoundingClientRect();
            if (clientY >= rect.top && clientY <= rect.bottom) {
                const dynamicEdge = Math.min(edgeThreshold, Math.max(30, rect.height * 0.2));
                let delta = 0;

                if (clientY < rect.top + dynamicEdge) {
                    const ratio = (rect.top + dynamicEdge - clientY) / dynamicEdge;
                    delta = -Math.max(1, Math.round(ratio * maxStep));
                } else if (clientY > rect.bottom - dynamicEdge) {
                    const ratio = (clientY - (rect.bottom - dynamicEdge)) / dynamicEdge;
                    delta = Math.max(1, Math.round(ratio * maxStep));
                }

                if (delta !== 0) {
                    container.scrollTop += delta;
                    return;
                }
            }
        }

        const viewportHeight = window.innerHeight || 0;
        if (viewportHeight <= 0) return;

        if (clientY < edgeThreshold) {
            const ratio = (edgeThreshold - clientY) / edgeThreshold;
            window.scrollBy(0, -Math.max(1, Math.round(ratio * 16)));
            return;
        }

        if (clientY > viewportHeight - edgeThreshold) {
            const ratio = (clientY - (viewportHeight - edgeThreshold)) / edgeThreshold;
            window.scrollBy(0, Math.max(1, Math.round(ratio * 16)));
        }
    };

    const handleNativeWidgetGapDragOver = (event, sectionId, columnId, widgetIndex) => {
        if (!activeDrag || !draggedWidget) return;

        event.preventDefault();
        event.stopPropagation();
        autoScrollDuringNativeDrag(event.clientY);

        const rect = event.currentTarget.getBoundingClientRect();
        const placeBefore = event.clientY < rect.top + (rect.height / 2);
        setNativeDropPosition(sectionId, columnId, placeBefore ? widgetIndex : widgetIndex + 1);
    };

    const handleAddColumn = (sectionId, options = {}) => {
        const {
            anchorIndex = null,
            insertIndex: requestedInsertIndex = null,
            placement = 'auto',
        } = options;

        saveToHistory();
        setSections((prev) => prev.map((section) => {
            if (section.id !== sectionId) return section;
            const currentColumns = section.columns || [];
            if (currentColumns.length >= MAX_SECTION_COLUMNS) return section;
            const requestedSafeInsertIndex = Number.isInteger(requestedInsertIndex)
                ? Math.max(0, Math.min(requestedInsertIndex, currentColumns.length))
                : currentColumns.length;
            const currentWidths = currentColumns.map((column) => resolveResponsiveValue(column.width, '100%'));
            const safeAnchorIndex = Number.isInteger(anchorIndex)
                ? Math.max(0, Math.min(anchorIndex, currentColumns.length - 1))
                : null;
            const inlineInsertion = placement === 'inline' && safeAnchorIndex !== null
                ? calculateInlineColumnInsertion(currentWidths, safeAnchorIndex)
                : null;
            const insertIndex = inlineInsertion?.startNewRow
                ? inlineInsertion.rowEndIndex
                : requestedSafeInsertIndex;
            const nextColumnWidth = placement === 'new-row'
                ? '100%'
                : inlineInsertion
                    ? inlineInsertion.newWidth
                    : calculateNextColumnWidth(currentWidths);
            const nextColumns = [...currentColumns];
            nextColumns.splice(insertIndex, 0, {
                id: makeBuilderId('column'),
                width: {
                    desktop: '100%',
                    tablet: '100%',
                    mobile: '100%',
                    [deviceType]: nextColumnWidth,
                },
                widgets: [],
                settings: {},
            });

            return {
                ...section,
                columns: nextColumns,
                layout: { ...(section.layout || {}), columns: nextColumns.length },
            };
        }));
        setIsDirty(true);
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over) {
            setActiveDragData(null);
            return;
        }

        const activeData = active.data.current;
        const overData = over.data.current;
        if (!activeData || !overData) {
            setActiveDragData(null);
            return;
        }

        if (activeData.type === 'section') {
            const targetSectionId = overData.sectionId
                || (typeof over.id === 'string' && over.id.startsWith('section-') ? over.id.replace('section-', '') : null);

            if (!targetSectionId) {
                setActiveDragData(null);
                return;
            }

            const oldIndex = findSectionIndex(activeData.sectionId);
            const newIndex = findSectionIndex(targetSectionId);
            if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
                setActiveDragData(null);
                return;
            }

            saveToHistory();
            setSections((prev) => arrayMove(prev, oldIndex, newIndex));
            setIsDirty(true);
            setActiveDragData(null);
            return;
        }

        if (
            activeData.type === 'column' &&
            (overData.type === 'column' || overData.type === 'widget') &&
            activeData.sectionId === overData.sectionId
        ) {
            const targetColumnId = overData.columnId;
            if (!targetColumnId) {
                setActiveDragData(null);
                return;
            }

            saveToHistory();
            setSections((prev) => prev.map((section) => {
                if (section.id !== activeData.sectionId) return section;
                const oldIndex = section.columns.findIndex((column) => column.id === activeData.columnId);
                const newIndex = section.columns.findIndex((column) => column.id === targetColumnId);
                if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return section;
                return {
                    ...section,
                    columns: arrayMove(section.columns, oldIndex, newIndex),
                };
            }));
            setIsDirty(true);
            setActiveDragData(null);
            return;
        }

        if (activeData.type === 'widget' && (overData.type === 'widget' || overData.type === 'column')) {
            saveToHistory();
            setSections((prev) => {
                const next = prev.map((section) => ({
                    ...section,
                    columns: (section.columns || []).map((column) => ({
                        ...column,
                        widgets: [...(column.widgets || [])],
                    })),
                }));

                const sourceSectionIndex = next.findIndex((section) => section.id === activeData.sectionId);
                if (sourceSectionIndex < 0) return prev;

                const sourceColumnIndex = next[sourceSectionIndex].columns.findIndex((column) => column.id === activeData.columnId);
                if (sourceColumnIndex < 0) return prev;

                const sourceWidgets = next[sourceSectionIndex].columns[sourceColumnIndex].widgets;
                const sourceWidgetIndex = sourceWidgets.findIndex((widget) => widget.id === activeData.widgetId);
                if (sourceWidgetIndex < 0) return prev;

                const targetSectionId = overData.sectionId;
                const targetColumnId = overData.columnId;

                const targetSectionIndex = next.findIndex((section) => section.id === targetSectionId);
                if (targetSectionIndex < 0) return prev;

                const targetColumnIndex = next[targetSectionIndex].columns.findIndex((column) => column.id === targetColumnId);
                if (targetColumnIndex < 0) return prev;

                const isSameColumn = sourceSectionIndex === targetSectionIndex && sourceColumnIndex === targetColumnIndex;
                if (isSameColumn && overData.type === 'widget') {
                    const targetIndex = sourceWidgets.findIndex((widget) => widget.id === overData.widgetId);
                    if (targetIndex < 0 || targetIndex === sourceWidgetIndex) return prev;

                    next[sourceSectionIndex].columns[sourceColumnIndex].widgets = arrayMove(
                        sourceWidgets,
                        sourceWidgetIndex,
                        targetIndex
                    );
                    return next;
                }

                const [movedWidget] = sourceWidgets.splice(sourceWidgetIndex, 1);

                const targetWidgets = next[targetSectionIndex].columns[targetColumnIndex].widgets;
                let insertAt = targetWidgets.length;
                if (overData.type === 'widget') {
                    const overIndex = targetWidgets.findIndex((widget) => widget.id === overData.widgetId);
                    insertAt = overIndex >= 0 ? overIndex : targetWidgets.length;
                }

                targetWidgets.splice(insertAt, 0, movedWidget);
                return next;
            });
            setIsDirty(true);
            setActiveDragData(null);
            return;
        }

        setActiveDragData(null);
    };

    const handleDragStart = (event) => {
        setActiveDragData(event?.active?.data?.current || null);
    };

    const sectionRenderData = useCanvasRenderData({
        sections,
        deviceType,
        recentlyAddedSectionIds,
        recentlyAddedColumnKeys,
        isPreview,
    });

    const activeDragLabel = useMemo(() => {
        if (!activeDragData) return null;
        if (activeDragData.type === 'section') return 'Section';
        if (activeDragData.type === 'column') return 'Column';
        if (activeDragData.type === 'widget') {
            const section = sections.find((item) => item.id === activeDragData.sectionId);
            const column = section?.columns?.find((item) => item.id === activeDragData.columnId);
            const widget = column?.widgets?.find((item) => item.id === activeDragData.widgetId);
            return widget?.type || 'Widget';
        }
        return 'Dragging';
    }, [activeDragData, sections]);

    useEffect(() => {
        if (!activeDrag) {
            setNativeDropTarget(null);
        }
    }, [activeDrag]);

    useEffect(() => {
        if (isPreview) return undefined;

        const handleKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            setHoveredNode(null);
            clearSelection();
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [clearSelection, isPreview]);

    const handleCanvasPointerMove = (event) => {
        if (isPreview || activeDragData) return;

        const widgetElement = event.target.closest('[data-widget-id]');
        const columnElement = event.target.closest('[data-column-id]');
        const sectionElement = event.target.closest('[data-section-shell]');
        let nextNode = null;

        if (widgetElement) {
            nextNode = {
                type: 'widget',
                sectionId: widgetElement.dataset.widgetSection,
                columnId: widgetElement.dataset.widgetColumn,
                widgetId: widgetElement.dataset.widgetId,
            };
        } else if (columnElement) {
            nextNode = {
                type: 'column',
                sectionId: columnElement.dataset.columnSection,
                columnId: columnElement.dataset.columnId,
            };
        } else if (sectionElement) {
            nextNode = {
                type: 'section',
                sectionId: sectionElement.dataset.sectionShell,
            };
        }

        const nextKey = nextNode
            ? `${nextNode.type}:${nextNode.sectionId}:${nextNode.columnId || ''}:${nextNode.widgetId || ''}`
            : '';

        setHoveredNode((currentNode) => {
            const currentKey = currentNode
                ? `${currentNode.type}:${currentNode.sectionId}:${currentNode.columnId || ''}:${currentNode.widgetId || ''}`
                : '';
            return currentKey === nextKey ? currentNode : nextNode;
        });
    };

    const handleCanvasClick = (event) => {
        if (isPreview) return;
        if (event.target.closest('[data-section-shell], button, a, input, select, textarea, [role="menuitem"]')) return;
        clearSelection();
    };

    return (
        <div
            onPointerMove={handleCanvasPointerMove}
            onPointerLeave={isPreview ? undefined : () => setHoveredNode(null)}
            onClick={handleCanvasClick}
            onDragOver={(e) => {
                e.preventDefault();
                if (activeDrag && draggedWidget) {
                    autoScrollDuringNativeDrag(e.clientY);
                }
            }}
            style={{ borderRadius: 8, minHeight: '88vh', boxSizing: 'border-box', transition: '0.2s' }}
            className={`${isPreview ? '' : 'border-gray-300 border-2 border-dashed'} flex items-start justify-center relative`}
        >
            <style>
                {`
                .builder-fade-in {
                    animation: builderFadeIn 420ms ease-out;
                }

                @keyframes builderFadeIn {
                    from {
                        opacity: 0;
                        transform: translateY(8px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }
                `}
            </style>
            <div className="mx-auto relative transition-all duration-300" style={canvasStyle}>
                {(deviceType === 'tablet' || deviceType === 'mobile') && (
                    <div style={{ position: 'absolute', top: '5px', left: '50%', transform: 'translateX(-50%)', width: '120px', height: '18px', background: '#000', borderRadius: '20px' }} />
                )}

                <div
                    ref={canvasScrollRef}
                    className={`scrollbar-hide ${isPreview ? '' : 'pt-7'}`}
                    style={deviceBodyStyle}
                >
                    {sections.length === 0 ? (
                        <div className="flex items-center justify-center  py-10">
                            <div className="text-center text-gray-400">
                                <p className="text-lg mb-2">Add a section to start</p>
                                <p className="text-sm">Then drag widgets into any column</p>
                            </div>
                        </div>
                    ) : (
                        <DndContext
                            sensors={sensors}
                            collisionDetection={closestCorners}
                            onDragStart={handleDragStart}
                            onDragEnd={handleDragEnd}
                            onDragCancel={() => setActiveDragData(null)}
                        >
                            <SortableContext items={sections.map((section) => `section-${section.id}`)} strategy={verticalListSortingStrategy}>
                                {sectionRenderData.map(({ section, columns, sectionHoverClass, sectionGap, sectionSpacingStyle, sectionSurfaceStyle, sectionContainerStyle, isNewSection, columnRenderData }) => {
                                    const sectionId = String(section.id);
                                    const hoveredInSection = hoveredNode?.sectionId === sectionId;
                                    const selectedInSection =
                                        String(selectedSection) === sectionId ||
                                        String(selectedColumnPath?.sectionId) === sectionId ||
                                        String(selectedWidgetPath?.sectionId) === sectionId;
                                    const sectionIsActive =
                                        String(selectedSection) === sectionId &&
                                        !selectedColumnPath &&
                                        !selectedWidgetPath;
                                    const sectionIsHovered =
                                        hoveredNode?.type === 'section' &&
                                        hoveredNode.sectionId === sectionId;
                                    const sectionToolbarVisible =
                                        sectionIsHovered ||
                                        (sectionIsActive && !hoveredNode);
                                    const sectionInteractionVisible =
                                        hoveredInSection || selectedInSection;

                                    return (
                                        <div
                                            key={section.id}
                                            data-section-shell={section.id}
                                            className={`scroll-mt-8 ${isNewSection ? 'builder-fade-in' : ''}`}
                                            style={sectionSpacingStyle}
                                        >
                                            <SectionCard
                                                section={section}
                                                isPreview={isPreview}
                                                onSelect={() => selectSectionSettings(section.id)}
                                                onAddColumn={() => handleAddColumn(section.id, {
                                                    insertIndex: columns.length,
                                                })}
                                                canAddColumn={
                                                    !isPreview &&
                                                    columns.length < MAX_SECTION_COLUMNS
                                                }
                                                isActive={sectionIsActive}
                                                isHovered={sectionIsHovered}
                                                toolbarVisible={sectionToolbarVisible}
                                                labelVisible
                                                showAddColumnFooter={
                                                    deviceType !== 'desktop' &&
                                                    columns.length < MAX_SECTION_COLUMNS &&
                                                    sectionInteractionVisible
                                                }
                                            >
                                                <div
                                                    id={getCustomCssAttributes(section.id, section.settings).id}
                                                    style={sectionSurfaceStyle}
                                                    className={`rounded relative overflow-visible ${sectionHoverClass} ${getCustomCssAttributes(section.id, section.settings).className} ${getBackgroundMotionClassName(section.settings?.background)}`}
                                                >
                                                    <CustomCssStyle
                                                        scopeId={section.id}
                                                        customCSS={section.settings?.customCSS}
                                                    />
                                                    <HoverStyle className={sectionHoverClass} settings={section.settings || {}} />
                                                    <BackgroundMediaLayer background={section.settings?.background} />
                                                    <div data-section-container={section.id} style={sectionContainerStyle} className="relative z-10">
                                                        <SortableContext items={columns.map((column) => `column-${section.id}-${column.id}`)} strategy={horizontalListSortingStrategy}>
                                                            <div className="flex flex-wrap items-start" style={{ gap: sectionGap }}>
                                                            {columnRenderData.map(({ column, columnIndex, isNewColumn, columnHoverClass, currentLayoutWidth, columnBodyStyle, columnContentStyle }) => {
                                                                const widgets = column.widgets || [];
                                                                const columnId = String(column.id);
                                                                const columnIsActive =
                                                                    String(selectedColumnPath?.sectionId) === sectionId &&
                                                                    String(selectedColumnPath?.columnId) === columnId;
                                                                const columnIsHovered =
                                                                    hoveredNode?.type === 'column' &&
                                                                    hoveredNode.sectionId === sectionId &&
                                                                    hoveredNode.columnId === columnId;
                                                                const columnToolbarVisible =
                                                                    columnIsHovered ||
                                                                    (columnIsActive && !hoveredNode);
                                                                const isDropTargetColumn =
                                                                    nativeDropTarget?.sectionId === section.id &&
                                                                    nativeDropTarget?.columnId === column.id;
                                                                const dropInsertIndex = isDropTargetColumn ? nativeDropTarget.index : widgets.length;

                                                                return (
                                                                <ColumnCard
                                                                    key={column.id}
                                                                    sectionId={section.id}
                                                                    column={column}
                                                                    columnIndex={columnIndex}
                                                                    isPreview={isPreview}
                                                                    activeDrag={activeDrag}
                                                                    onSelectSetting={() => selectColumnSettings({ sectionId: section.id, columnId: column.id })}
                                                                    onAddAfter={() => handleAddColumn(section.id, {
                                                                        anchorIndex: columnIndex,
                                                                        insertIndex: columnIndex + 1,
                                                                        placement: 'inline',
                                                                    })}
                                                                    onAddBelow={() => {
                                                                        const currentWidths = columns.map((item) => resolveResponsiveValue(item.width, '100%'));
                                                                        const row = resolveColumnRows(currentWidths).rows.find((item) => item.indexes.includes(columnIndex));
                                                                        const rowEndIndex = row ? Math.max(...row.indexes) + 1 : columnIndex + 1;

                                                                        handleAddColumn(section.id, {
                                                                            anchorIndex: columnIndex,
                                                                            insertIndex: rowEndIndex,
                                                                            placement: 'new-row',
                                                                        });
                                                                    }}
                                                                    columnBodyStyle={columnBodyStyle}
                                                                    columnContentStyle={columnContentStyle}
                                                                    columnHoverClass={columnHoverClass}
                                                                    isActive={columnIsActive}
                                                                    isHovered={columnIsHovered}
                                                                    toolbarVisible={columnToolbarVisible}
                                                                    labelVisible
                                                                    isNewColumn={isNewColumn}
                                                                    columnLayoutWidth={currentLayoutWidth}
                                                                    canAddAfter={
                                                                        !isPreview &&
                                                                        deviceType === 'desktop' &&
                                                                        columns.length < MAX_SECTION_COLUMNS
                                                                    }
                                                                    canAddBelow={
                                                                        !isPreview &&
                                                                        deviceType === 'desktop' &&
                                                                        columns.length < MAX_SECTION_COLUMNS
                                                                    }
                                                                    addControlVisible={columnIsHovered}
                                                                    addControlEmphasized={columnIsHovered}
                                                                    canResizeRight={!isPreview}
                                                                    canResizeLeft={!isPreview}
                                                                    onStartResizeRight={(e) => startColumnResize(e, section.id, columnIndex, 'right')}
                                                                    onStartResizeLeft={(e) => startColumnResize(e, section.id, columnIndex, 'left')}
                                                                >
                                                                        <div
                                                                            onDragOver={(e) => {
                                                                                e.preventDefault();
                                                                                if (activeDrag && draggedWidget) {
                                                                                    autoScrollDuringNativeDrag(e.clientY);
                                                                                    setNativeDropPosition(section.id, column.id, widgets.length);
                                                                                }
                                                                            }}
                                                                            onDrop={(e) => handleWidgetNativeDrop(e, section.id, column.id, widgets.length)}
                                                                            className={`min-h-5 rounded ${activeDrag ? 'bg-blue-50' : ''}`}
                                                                            style={columnContentStyle}
                                                                        >
                                                                            <SortableContext
                                                                                items={widgets.map((widget) => `widget-${section.id}-${column.id}-${widget.id}`)}
                                                                                strategy={verticalListSortingStrategy}
                                                                            >
                                                                                {widgets.length === 0 && (
                                                                                    <div className="rounded border border-dashed py-15 text-center text-xs text-gray-400">
                                                                                        Drop widgets here
                                                                                    </div>
                                                                                )}

                                                                                {activeDrag && draggedWidget && dropInsertIndex === 0 && (
                                                                                    <div className="mb-2 h-0.5 rounded-full bg-blue-500 shadow-[0_0_0_2px_rgba(59,130,246,0.18)]" />
                                                                                )}

                                                                                {widgets.map((widget, widgetIndex) => (
                                                                                    <div
                                                                                        key={widget.id}
                                                                                        onDragOver={(e) => handleNativeWidgetGapDragOver(e, section.id, column.id, widgetIndex)}
                                                                                    >
                                                                                        <WidgetCard
                                                                                            sectionId={section.id}
                                                                                            columnId={column.id}
                                                                                            widget={widget}
                                                                                            layoutSections={getWidgetConfig(widget.type)?.usesLayoutContext ? sections : undefined}
                                                                                            entity={entity}
                                                                                            isPreview={isPreview}
                                                                                            deviceType={deviceType}
                                                                                            isActive={
                                                                                                String(selectedWidgetPath?.sectionId) === sectionId &&
                                                                                                String(selectedWidgetPath?.columnId) === columnId &&
                                                                                                String(selectedWidgetPath?.widgetId) === String(widget.id)
                                                                                            }
                                                                                            isHovered={
                                                                                                hoveredNode?.type === 'widget' &&
                                                                                                hoveredNode.sectionId === sectionId &&
                                                                                                hoveredNode.columnId === columnId &&
                                                                                                hoveredNode.widgetId === String(widget.id)
                                                                                            }
                                                                                            toolbarVisible={
                                                                                                (
                                                                                                    hoveredNode?.type === 'widget' &&
                                                                                                    hoveredNode.sectionId === sectionId &&
                                                                                                    hoveredNode.columnId === columnId &&
                                                                                                    hoveredNode.widgetId === String(widget.id)
                                                                                                ) ||
                                                                                                (
                                                                                                    !hoveredNode &&
                                                                                                    String(selectedWidgetPath?.sectionId) === sectionId &&
                                                                                                    String(selectedWidgetPath?.columnId) === columnId &&
                                                                                                    String(selectedWidgetPath?.widgetId) === String(widget.id)
                                                                                                )
                                                                                            }
                                                                                            onSelect={() => selectWidgetSettings({ sectionId: section.id, columnId: column.id, widgetId: widget.id })}
                                                                                        />

                                                                                        {activeDrag && draggedWidget && dropInsertIndex === widgetIndex + 1 && (
                                                                                            <div className="mb-2 h-0.5 rounded-full bg-blue-500 shadow-[0_0_0_2px_rgba(59,130,246,0.18)]" />
                                                                                        )}
                                                                                    </div>
                                                                                ))}
                                                                            </SortableContext>
                                                                        </div>
                                                                </ColumnCard>
                                                                );
                                                            })}
                                                            </div>
                                                        </SortableContext>
                                                    </div>
                                                </div>
                                            </SectionCard>
                                        </div>
                                    );
                                })}
                            </SortableContext>

                            <DragOverlay>
                                {activeDragLabel ? (
                                    <div className="rounded border border-blue-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 shadow-2xl">
                                        {activeDragLabel}
                                    </div>
                                ) : null}
                            </DragOverlay>
                        </DndContext>
                    )}
                    {!isPreview && (
                        <div className="mb-3 flex justify-center px-2">
                            {showSectionLayoutPicker ? (
                                <SectionLayoutPicker
                                    onSelect={addLayoutSection}
                                    onClose={() => setShowSectionLayoutPicker(false)}
                                />
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowSectionLayoutPicker(true)}
                                    className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                                >
                                    <Plus className="h-4 w-4" />
                                    Add New Section
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
