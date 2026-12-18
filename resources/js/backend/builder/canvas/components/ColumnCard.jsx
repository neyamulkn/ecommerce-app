import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus } from 'lucide-react';
import { memo } from 'react';

import BackgroundMediaLayer from './BackgroundMediaLayer';
import BuilderNodeToolbar from './BuilderNodeToolbar';
import HoverStyle from './HoverStyle';
import BuilderNodeMenu from '../../components/BuilderNodeMenu';
import { builderNodeLabel, isBuilderNodeHidden } from '../../utils/builderNodeActions';
import { getBackgroundMotionClassName } from '../../widgets/helpers/BackgroundMotionLayer';
import { CustomCssStyle } from '../../widgets/helpers/CustomCss';
import { getCustomCssAttributes } from '../../widgets/helpers/customCssUtils';

const ColumnCard = memo(function ColumnCard({ sectionId, column, columnIndex = 0, children, activeDrag, onSelectSetting, onAddAfter, onAddBelow, columnBodyStyle, columnHoverClass, columnLayoutWidth, isActive = false, isHovered = false, toolbarVisible = false, labelVisible = true, isNewColumn = false, canAddAfter = false, canAddBelow = false, addControlVisible = false, addControlEmphasized = false, canResizeRight = false, canResizeLeft = false, onStartResizeRight, onStartResizeLeft, isPreview = false }) {
    const hidden = isBuilderNodeHidden(column);
    const sortableId = `column-${sectionId}-${column.id}`;
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: sortableId,
        data: { type: 'column', sectionId, columnId: column.id },
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : hidden && !isPreview ? 0.5 : 1,
        position: 'relative',
        width: columnLayoutWidth || '100%',
        zIndex: isDragging ? 1300 : 'auto',
        borderColor: activeDrag ? '#3b82f6' : '#e5e7eb',
        boxShadow: isDragging ? '0 8px 24px rgba(0,0,0,0.16)' : undefined,
    };

    const label = builderNodeLabel(column, `Column ${columnIndex + 1}`);
    if (isPreview && hidden) return null;

    const handleColumnClick = (event) => {
        if (event.target.closest('[data-widget-id]')) return;
        if (event.target.closest('button, a, input, select, textarea, [role="menuitem"]')) return;
        onSelectSetting?.();
    };

    const isHighlighted = isActive || isHovered;
    const customAttributes = getCustomCssAttributes(`${sectionId}-column-${column.id}`, column.settings);

    return (
        <div
            ref={setNodeRef}
            style={style}
            data-column-section={sectionId}
            data-column-id={column.id}
            onClick={isPreview ? undefined : handleColumnClick}
            className={`group/column relative overflow-visible rounded ${isPreview ? '' : `border border-dashed transition ${isHighlighted ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-300'}`} ${isNewColumn ? 'builder-fade-in' : ''}`}
        >
            {!isPreview && (
                <div className="absolute -top-7 right-0 z-[60] max-w-full">
                    <BuilderNodeToolbar
                        label={label}
                        dragHandleProps={{ ...attributes, ...listeners }}
                        onSettings={onSelectSetting}
                        status={hidden ? 'Hidden' : null}
                        nodeMenu={<BuilderNodeMenu target={{ type: 'column', sectionId, columnId: column.id }} fallbackLabel={`Column ${columnIndex + 1}`} className="flex h-full items-center border-l border-white/20 px-2 text-blue-50 hover:bg-white/15" />}
                        isActive={isActive}
                        isVisible={toolbarVisible}
                        isDiscoverable={labelVisible}
                    />
                </div>
            )}
            {!isPreview && canAddAfter && (
                <button
                    type="button"
                    onClick={onAddAfter}
                    className={`absolute right-0 top-1/2 z-40 inline-flex h-6 w-6 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border bg-white text-blue-600 shadow-sm transition focus:outline-none focus:ring-2 focus:ring-blue-200 ${
                        addControlVisible
                            ? `pointer-events-auto ${addControlEmphasized ? 'scale-100 border-blue-500 opacity-100' : 'scale-95 border-blue-300 opacity-75'}`
                            : 'pointer-events-none scale-90 border-blue-200 opacity-0'
                    } group-hover/column:pointer-events-auto group-hover/column:scale-100 group-hover/column:opacity-100 hover:scale-110 hover:border-blue-500 hover:bg-blue-50 hover:opacity-100`}
                    title="Add column to the right"
                    aria-label="Add column to the right"
                >
                    <Plus className="h-3.5 w-3.5" />
                </button>
            )}
            {!isPreview && canAddBelow && (
                <button
                    type="button"
                    onClick={onAddBelow}
                    className={`absolute bottom-0 left-1/2 z-40 inline-flex h-6 w-6 -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border bg-white text-blue-600 shadow-sm transition focus:outline-none focus:ring-2 focus:ring-blue-200 ${
                        addControlVisible
                            ? `pointer-events-auto ${addControlEmphasized ? 'scale-100 border-blue-500 opacity-100' : 'scale-95 border-blue-300 opacity-75'}`
                            : 'pointer-events-none scale-90 border-blue-200 opacity-0'
                    } group-hover/column:pointer-events-auto group-hover/column:scale-100 group-hover/column:opacity-100 hover:scale-110 hover:border-blue-500 hover:bg-blue-50 hover:opacity-100`}
                    title="Add column in a new row below"
                    aria-label="Add column in a new row below"
                >
                    <Plus className="h-3.5 w-3.5" />
                </button>
            )}
            <div
                id={customAttributes.id}
                className={`min-h-10 relative overflow-visible ${columnHoverClass || ''} ${customAttributes.className} ${getBackgroundMotionClassName(column.settings?.background)}`}
                style={columnBodyStyle}
            >
                <CustomCssStyle
                    scopeId={`${sectionId}-column-${column.id}`}
                    customCSS={column.settings?.customCSS}
                />
                <HoverStyle className={columnHoverClass} settings={column.settings || {}} />
                <BackgroundMediaLayer background={column.settings?.background} />
                <div className="relative z-10 flex flex-1 flex-col">{children}</div>
                {canResizeLeft && (
                    <button
                        type="button"
                        onMouseDown={onStartResizeLeft}
                        className="absolute -left-1 top-0 h-full w-2 cursor-col-resize z-30"
                        title="Resize columns"
                    />
                )}
                {canResizeRight && (
                    <button
                        type="button"
                        onMouseDown={onStartResizeRight}
                        className="absolute -right-1 top-0 h-full w-2 cursor-col-resize z-30"
                        title="Resize columns"
                    />
                )}
            </div>
        </div>
    );
});

export default ColumnCard;
