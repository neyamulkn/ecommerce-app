import { Copy, Eye, EyeOff, MoreHorizontal, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useRef } from 'react';

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@backend/components/ui/dropdown-menu';
import { normalizeBuilderSections, prepareBuilderSectionsForSave, useBuilderHistory, useBuilderSections, useBuilderSelection, useBuilderStatus } from '@backend/contexts/BuilderContext';

import { MAX_SECTION_COLUMNS } from '../canvas/utils/builderFactory';
import { applyBuilderNodeAction, builderNodeLabel, findBuilderNode, isBuilderNodeHidden } from '../utils/builderNodeActions';

export default function BuilderNodeMenu({ target, fallbackLabel, className = '' }) {
    const { sections, setSections } = useBuilderSections();
    const { saveToHistory } = useBuilderHistory();
    const { clearSelection, selectSectionSettings, selectColumnSettings, selectWidgetSettings, setRenameTarget } = useBuilderSelection();
    const { setIsDirty } = useBuilderStatus();
    const renameRequestedRef = useRef(false);
    const node = findBuilderNode(sections, target);
    const section = sections.find((item) => item.id === target.sectionId);
    if (!node || section?._builder?.read_only) return null;

    const label = builderNodeLabel(node, fallbackLabel);
    const hidden = isBuilderNodeHidden(node);
    const canReset = target.type === 'section' && node._builder?.entity_only && node._builder.template_section
        && (node._builder.overridden || prepareBuilderSectionsForSave([node])[0]._builder?.use_template === false);
    const duplicateDisabled = target.type === 'column' && section.columns.length >= MAX_SECTION_COLUMNS;

    const applyAction = (action, value) => {
        saveToHistory();
        setSections((current) => applyBuilderNodeAction(current, target, action, value));
        setIsDirty(true);
        if (action === 'remove' || action === 'reset') clearSelection();
    };
    const startRename = () => {
        renameRequestedRef.current = true;
        if (target.type === 'section') selectSectionSettings(target.sectionId);
        else if (target.type === 'column') selectColumnSettings(target);
        else selectWidgetSettings(target);
        setRenameTarget(target);
    };

    return (
        <>
            <DropdownMenu modal={false} onOpenChange={(open) => { if (open) renameRequestedRef.current = false; }}>
                <DropdownMenuTrigger asChild>
                    <button type="button" className={className || 'rounded p-1 hover:bg-black/5'} title={`${label} actions`} aria-label={`${label} actions`}>
                        <MoreHorizontal className="h-4 w-4" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={(event) => { if (renameRequestedRef.current) event.preventDefault(); }}>
                    <DropdownMenuItem disabled={duplicateDisabled} title={duplicateDisabled ? 'Maximum 12 columns per section' : `Duplicate ${target.type}`} onSelect={() => applyAction('duplicate')}>
                        <Copy className="h-4 w-4" />Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuItem title={`Rename ${target.type} for the editor`} onSelect={startRename}>
                        <Pencil className="h-4 w-4" />Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem title={`${hidden ? 'Show' : 'Hide'} this ${target.type} on the live page`} onSelect={() => applyAction('visibility')}>
                        {hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}{hidden ? 'Show' : 'Hide'}
                    </DropdownMenuItem>
                    {canReset && (
                        <DropdownMenuItem title="Restore only this section’s content, style, columns and widgets from the main template" onSelect={() => applyAction('reset', normalizeBuilderSections([node._builder.template_section])[0])}>
                            <RotateCcw className="h-4 w-4" />Reset section to default
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" title={`Remove ${target.type}`} onSelect={() => applyAction('remove')}>
                        <Trash2 className="h-4 w-4" />Remove
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
}
