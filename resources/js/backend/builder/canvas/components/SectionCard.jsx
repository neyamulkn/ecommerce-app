import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus } from 'lucide-react';
import { memo } from 'react';

import { getBuilderSectionAnchorId } from '@/shared/builderSectionAnchors';

import BuilderNodeToolbar from './BuilderNodeToolbar';
import BuilderNodeMenu from '../../components/BuilderNodeMenu';
import { builderNodeLabel, isBuilderNodeHidden } from '../../utils/builderNodeActions';


const SectionCard = memo(function SectionCard({ section, children, onSelect, onAddColumn, canAddColumn = false, isActive = false, isHovered = false, toolbarVisible = false, labelVisible = true, showAddColumnFooter = false, isPreview = false }) {
    const builderMetadata = section?._builder || {};
    const isShared = builderMetadata.scope === 'template';
    const isInherited = isShared && builderMetadata.entity_only;
    const hidden = isBuilderNodeHidden(section);
    const isReadOnly = builderMetadata.read_only === true;
    const sortableId = `section-${section.id}`;
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: sortableId,
        data: { type: 'section', sectionId: section.id },
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : hidden && !isPreview ? 0.5 : 1,
        position: 'relative',
        zIndex: isDragging ? 1200 : 'auto',
        boxShadow: isDragging ? '0 10px 30px rgba(0,0,0,0.18)' : undefined,
    };

    if (isPreview && hidden) return null;

    const handleSectionClick = (event) => {
        if (event.target.closest('[data-column-id], [data-widget-id]')) return;
        if (event.target.closest('button, a, input, select, textarea, [role="menuitem"]')) return;
        onSelect?.();
    };

    const isHighlighted = isActive || isHovered;

    return (
        <div
            ref={setNodeRef}
            id={getBuilderSectionAnchorId(section.id)}
            data-builder-section-id={section.id}
            style={style}
            onClick={isPreview ? undefined : handleSectionClick}
            className={`relative overflow-visible ${isPreview ? '' : `rounded border transition ${isHighlighted ? 'border-blue-500 ring-1 ring-blue-300' : 'border-gray-200'}`}`}
        >
            {!isPreview && (
                <div className="absolute -top-7 left-0 z-[70] max-w-full">
                    <BuilderNodeToolbar
                        label={builderNodeLabel(section, 'Section')}
                        status={hidden ? 'Hidden' : isInherited ? (builderMetadata.overridden ? 'Customized' : 'Inherited') : isShared ? 'Global' : null}
                        dragHandleProps={{ ...attributes, ...listeners }}
                        onSettings={isReadOnly ? null : onSelect}
                        primaryAction={
                            !isReadOnly && canAddColumn
                                ? {
                                    label: 'Add column',
                                    icon: Plus,
                                    onSelect: onAddColumn,
                                }
                                : null
                        }
                        nodeMenu={!isReadOnly && <BuilderNodeMenu target={{ type: 'section', sectionId: section.id }} fallbackLabel="Section" className="flex h-full items-center border-l border-white/20 px-2 text-blue-50 hover:bg-white/15" />}
                        isActive={isActive}
                        isVisible={toolbarVisible}
                        isDiscoverable={labelVisible}
                    />
                </div>
            )}
            <div className={isReadOnly && !isPreview ? 'pointer-events-none select-none' : ''}>
                {children}
            </div>
            {!isPreview && showAddColumnFooter && !isReadOnly && (
                <div className="flex justify-center border-t border-gray-100 bg-white px-2 py-2">
                    <button
                        type="button"
                        onClick={onAddColumn}
                        className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition hover:border-blue-300 hover:bg-blue-100"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Add Column
                    </button>
                </div>
            )}
        </div>
    );
});

export default SectionCard;
