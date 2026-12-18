import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { memo, Suspense } from 'react';

import { useBuilderWidgetRegistry } from '@backend/contexts/BuilderContext';

import BuilderNodeToolbar from './BuilderNodeToolbar';
import BuilderNodeMenu from '../../components/BuilderNodeMenu';
import { builderNodeLabel, isBuilderNodeHidden } from '../../utils/builderNodeActions';
import CustomCss from '../../widgets/helpers/CustomCss';
import sectionMap from '../../widgets/sectionImport';

const WidgetCard = memo(function WidgetCard({ sectionId, columnId, widget, layoutSections, entity = null, onSelect, deviceType, isActive = false, isHovered = false, toolbarVisible = false, isPreview = false }) {
    const { getWidgetConfig } = useBuilderWidgetRegistry();
    const widgetConfig = getWidgetConfig(widget.type);
    const fallbackLabel = widgetConfig?.label || widget.type;
    const sortableId = `widget-${sectionId}-${columnId}-${widget.id}`;
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: sortableId,
        data: { type: 'widget', sectionId, columnId, widgetId: widget.id },
    });

    const Component = sectionMap[widget.type];
    const isInactive = isBuilderNodeHidden(widget);
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.92 : (isInactive ? 0.55 : 1),
        position: 'relative',
        zIndex: isDragging ? 2000 : 'auto',
        boxShadow: isDragging ? '0 14px 36px rgba(0,0,0,0.22)' : undefined,
    };

    if (isPreview && isInactive) {
        return null;
    }

    const handleWidgetContentClick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        onSelect?.();
    };

    const isHighlighted = isActive || isHovered;

    return (
        <div
            ref={setNodeRef}
            style={style}
            data-widget-section={sectionId}
            data-widget-column={columnId}
            data-widget-id={widget.id}
            className={`relative w-full min-w-0 max-w-full overflow-visible transition ${isHighlighted ? 'rounded ring-2 ring-blue-500 ring-offset-1' : ''}`}
        >
            {!isPreview && (
                <div className="absolute left-0 top-0 z-50 max-w-full">
                    <BuilderNodeToolbar
                        label={builderNodeLabel(widget, fallbackLabel)}
                        status={isInactive ? 'Hidden' : null}
                        dragHandleProps={{ ...attributes, ...listeners }}
                        onSettings={onSelect}
                        nodeMenu={<BuilderNodeMenu target={{ type: 'widget', sectionId, columnId, widgetId: widget.id }} fallbackLabel={fallbackLabel} className="flex h-full items-center border-l border-white/20 px-2 text-blue-50 hover:bg-white/15" />}
                        isActive={isActive}
                        isVisible={toolbarVisible}
                        placement="inside"
                    />
                </div>
            )}
            <div
                onClick={isPreview ? undefined : handleWidgetContentClick}
                className={isPreview ? '' : 'cursor-pointer'}
            >
                {Component ? (
                    <CustomCss
                        sectionId={`widget-${widget.id}`}
                        settings={widget.settings || {}}
                        deviceType={deviceType}
                        disableContentPointerEvents={!isPreview && !['SocialLinks', 'Accordion'].includes(widget.type)}
                    >
                        <Suspense fallback={<WidgetLoadingFallback />}>
                            <Component
                                data={widget.content || {}}
                                settings={widget.settings || {}}
                                deviceType={deviceType}
                                isPreview={isPreview}
                                entity={entity}
                                layoutSections={layoutSections}
                            />
                        </Suspense>
                    </CustomCss>
                ) : (
                    // Kept in the layout so it returns when its theme or module is back; visitors never see it.
                    <div className="rounded-md border border-dashed border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                        <strong className="font-semibold">{widget.type}</strong> is not available. It belongs to a theme
                        that is not active or a module that is disabled, so it is hidden on the site. Remove it or
                        activate that theme or module.
                    </div>
                )}
            </div>
        </div>
    );
}, (prev, next) => {
    return (
        prev.sectionId === next.sectionId &&
        prev.columnId === next.columnId &&
        prev.widget === next.widget &&
        prev.layoutSections === next.layoutSections &&
        prev.entity === next.entity &&
        prev.deviceType === next.deviceType &&
        prev.isActive === next.isActive &&
        prev.isHovered === next.isHovered &&
        prev.toolbarVisible === next.toolbarVisible &&
        prev.isPreview === next.isPreview
    );
});

function WidgetLoadingFallback() {
    return (
        <div className="space-y-2 rounded border border-gray-100 bg-white p-3" role="status" aria-label="Loading widget">
            <div className="h-4 w-1/3 animate-pulse rounded bg-gray-200" />
            <div className="h-10 animate-pulse rounded bg-gray-100" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-gray-200" />
        </div>
    );
}

export default WidgetCard;
