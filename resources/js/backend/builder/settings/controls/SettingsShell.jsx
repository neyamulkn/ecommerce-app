import { Maximize2, Minimize2, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { useBuilderDevice, useBuilderWidgetRegistry } from '@backend/contexts/BuilderContext';
import DynamicIcon from '@backend/helpers/DynamicIcon';

import BuilderNodeMenu from '../../components/BuilderNodeMenu';
import BuilderNodeName from '../../components/BuilderNodeName';
import useSelectedBuilderElement from '../hooks/useSelectedBuilderElement';

export default function SettingsShell({
    title,
    darkMode = false,
    onClose,
    tabs = null,
    children,
    allowExpand = false,
    expandedContentClassName = 'max-w-6xl',
    expandedTabsClassName = 'max-w-6xl',
}) {
    const { settingsPanelWidth, setSettingsPanelWidth } = useBuilderDevice();
    const [isExpanded, setIsExpanded] = useState(false);
    const expandedLayoutClassName = isExpanded ? `mx-auto w-full ${expandedContentClassName}` : '';
    const expandedTabLayoutClassName = isExpanded ? `mx-auto w-full ${expandedTabsClassName}` : '';
    const resizeRef = useRef(null);
    const resizeTo = (width) => setSettingsPanelWidth(Math.min(560, Math.max(320, Math.round(width))));
    const { type, section, column, columnIndex, widget, selectedWidgetPath } = useSelectedBuilderElement();
    const node = widget || column || section;
    const { getWidgetConfig } = useBuilderWidgetRegistry();
    const widgetConfig = widget ? getWidgetConfig(widget.type) : null;
    const fallbackLabel = type === 'widget' ? (widgetConfig?.label || widget?.type) : type === 'column' ? `Column ${columnIndex + 1}` : 'Section';
    const target = { type, sectionId: section?.id, columnId: selectedWidgetPath?.columnId || column?.id, widgetId: widget?.id };

    return (
        <div
            role="region"
            aria-label="Settings panel"
            style={{ '--settings-panel-width': isExpanded ? '100vw' : `${settingsPanelWidth}px` }}
            className={`relative flex h-full w-screen max-w-[100vw] flex-col border-l sm:w-[var(--settings-panel-width)] ${darkMode ? 'border-gray-700 bg-gray-900 text-gray-100' : 'border-gray-200 bg-white'}`}
            onKeyDown={(event) => { if (event.key === 'Escape' && isExpanded && !event.defaultPrevented) setIsExpanded(false); }}
        >
            <div className={`flex shrink-0 items-center justify-between border-b p-4 ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                {widget && <DynamicIcon name={widgetConfig?.icon || 'Box'} className="mr-2 h-4 w-4 shrink-0" />}
                {node ? (
                    <BuilderNodeName node={node} target={target} fallbackLabel={fallbackLabel} darkMode={darkMode} readOnly={section?._builder?.read_only === true} />
                ) : <h2 className="min-w-0 flex-1 truncate font-bold">{title}</h2>}
                {node && <BuilderNodeMenu key={`${type}:${node.id}`} target={target} fallbackLabel={fallbackLabel} />}
                {allowExpand && (
                    <button
                        type="button"
                        onClick={() => setIsExpanded((expanded) => !expanded)}
                        className={`rounded p-1 ${darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-100'}`}
                        title={isExpanded ? 'Restore panel size' : 'Expand settings'}
                        aria-label={isExpanded ? 'Restore panel size' : 'Expand settings'}
                        aria-pressed={isExpanded}
                    >
                        {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                    </button>
                )}
                <button
                    type="button"
                    onClick={onClose}
                    className={`rounded p-1 ${darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-100'}`}
                    title="Close settings"
                >
                    <X className={`h-5 w-5 ${darkMode ? 'text-gray-300' : 'text-gray-500'}`} />
                </button>
            </div>

            <div className={`shrink-0 ${isExpanded ? 'px-4' : ''}`}>
                <div className={expandedTabLayoutClassName}>{tabs}</div>
            </div>

            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-4 scrollbar-hide">
                <div className={expandedLayoutClassName}>{children}</div>
            </div>
            {!isExpanded && (
                <div
                    role="separator"
                    tabIndex={0}
                    aria-label="Resize settings panel"
                    aria-orientation="vertical"
                    aria-valuemin={320}
                    aria-valuemax={560}
                    aria-valuenow={settingsPanelWidth}
                    title="Drag to resize settings. Use arrow keys to adjust."
                    className="absolute inset-y-0 -left-1 z-10 hidden w-2 touch-none cursor-col-resize hover:bg-blue-500/30 focus-visible:bg-blue-500/30 focus-visible:outline-none sm:block"
                    onPointerDown={(event) => { event.preventDefault(); resizeRef.current = { x: event.clientX, width: settingsPanelWidth }; event.currentTarget.setPointerCapture(event.pointerId); }}
                    onPointerMove={(event) => { if (resizeRef.current) resizeTo(resizeRef.current.width - event.clientX + resizeRef.current.x); }}
                    onPointerUp={() => { resizeRef.current = null; }}
                    onPointerCancel={() => { resizeRef.current = null; }}
                    onLostPointerCapture={() => { resizeRef.current = null; }}
                    onKeyDown={(event) => {
                        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                        event.preventDefault();
                        resizeTo(event.key === 'Home' ? 320 : event.key === 'End' ? 560 : settingsPanelWidth + (event.key === 'ArrowLeft' ? 16 : -16));
                    }}
                />
            )}
        </div>
    );
}
