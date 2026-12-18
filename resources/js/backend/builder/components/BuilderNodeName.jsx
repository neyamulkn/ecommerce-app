import { Pencil } from 'lucide-react';
import { useRef, useState } from 'react';

import { useBuilderHistory, useBuilderSections, useBuilderSelection, useBuilderStatus } from '@backend/contexts/BuilderContext';

import { applyBuilderNodeAction, builderNodeLabel } from '../utils/builderNodeActions';

const targetKey = (target) => target
    ? `${target.type}:${target.sectionId}:${target.columnId || ''}:${target.widgetId || ''}`
    : '';

export default function BuilderNodeName({ node, target, fallbackLabel, darkMode = false, readOnly = false }) {
    const { renameTarget, setRenameTarget } = useBuilderSelection();
    const label = builderNodeLabel(node, fallbackLabel);
    const editing = !readOnly && targetKey(renameTarget) === targetKey(target);

    if (editing) {
        return <InlineNameEditor key={targetKey(target)} node={node} target={target} fallbackLabel={fallbackLabel} darkMode={darkMode} />;
    }

    return (
        <h2 className="min-w-0 flex-1 font-bold">
            <button
                type="button"
                disabled={readOnly}
                onClick={() => setRenameTarget(target)}
                title={readOnly ? label : 'Click to rename'}
                className={`group flex w-full min-w-0 items-center gap-1 rounded px-1 py-1 text-left ${darkMode ? 'text-gray-100 hover:bg-gray-800' : 'text-gray-800 hover:bg-gray-50'} disabled:cursor-default`}
            >
                <span className="truncate">{label}</span>
                {!readOnly && <Pencil className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60" />}
            </button>
        </h2>
    );
}

function InlineNameEditor({ node, target, fallbackLabel, darkMode }) {
    const [name, setName] = useState(() => builderNodeLabel(node, fallbackLabel));
    const finishedRef = useRef(false);
    const { setSections } = useBuilderSections();
    const { saveToHistory } = useBuilderHistory();
    const { setRenameTarget } = useBuilderSelection();
    const { setIsDirty } = useBuilderStatus();

    const finish = (cancel = false) => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        const trimmed = name.trim();
        const nextName = trimmed === fallbackLabel ? '' : trimmed;
        const currentName = typeof node.settings?.adminLabel === 'string' ? node.settings.adminLabel.trim() : '';

        if (!cancel && nextName !== currentName) {
            saveToHistory();
            setSections((sections) => applyBuilderNodeAction(sections, target, 'rename', nextName));
            setIsDirty(true);
        }
        setRenameTarget(null);
    };

    return (
        <input
            autoFocus
            aria-label="Editor name"
            title="Enter or click outside to apply. Escape to cancel."
            maxLength={100}
            value={name}
            placeholder={fallbackLabel}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => finish()}
            onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return;
                event.preventDefault();
                event.stopPropagation();
                finish(event.key === 'Escape');
            }}
            className={`min-w-0 flex-1 rounded border border-blue-500 px-2 py-1 text-sm font-bold outline-none ring-1 ring-blue-500 ${darkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-gray-800'}`}
        />
    );
}
