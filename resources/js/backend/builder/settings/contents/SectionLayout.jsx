import { useMemo } from 'react';

import { deepClone } from '@backend/builder/utils/clone';
import widgetList from '@backend/builder/widgetList';

const makeId = (prefix = 'id') => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;

function availableWidgets() {
    return widgetList.flatMap((group) => group.widgets || []).filter((widget) => widget.type !== 'SectionLayout');
}

function defaultColumns(count = 2) {
    return Array.from({ length: count }).map((_, index) => ({
        id: `column-${index + 1}-${Math.floor(Math.random() * 1000000)}`,
        width: '1fr',
        widgets: [],
    }));
}

export default function SectionLayout({ section, handleContentChange, selectedWidgetPath, updateNestedWidgetContent, updateNestedWidgetSettings, removeNestedWidget, setSelectedWidgetPath }) {
    const content = section.content || {};
    const layout = content.layout || { columns: 2, width: '100%', gap: 20 };
    const columns = Array.isArray(content.columns) && content.columns.length > 0 ? content.columns : defaultColumns(Number(layout.columns) || 2);

    const widgets = useMemo(() => availableWidgets(), []);

    const setLayoutValue = (key, value) => {
        handleContentChange('layout', { ...layout, [key]: value });
    };

    const setColumns = (nextColumns) => {
        handleContentChange('columns', nextColumns);
        setLayoutValue('columns', nextColumns.length);

        if (selectedWidgetPath) {
            const hasWidget = nextColumns.some((col) => col.id === selectedWidgetPath.columnId && (col.widgets || []).some((w) => w.id === selectedWidgetPath.widgetId));
            if (!hasWidget) {
                setSelectedWidgetPath(null);
            }
        }
    };

    const updateColumn = (columnId, updates) => {
        const nextColumns = columns.map((column) => (column.id === columnId ? { ...column, ...updates } : column));
        setColumns(nextColumns);
    };

    const addColumn = () => {
        const nextColumns = [...columns, { id: makeId('column'), width: '1fr', widgets: [] }];
        setColumns(nextColumns);
    };

    const removeColumn = (columnId) => {
        if (columns.length <= 1) return;
        setColumns(columns.filter((column) => column.id !== columnId));
    };

    const addWidgetToColumn = (columnId, type) => {
        const def = widgets.find((widget) => widget.type === type);
        if (!def) return;

        const nextColumns = columns.map((column) => {
            if (column.id !== columnId) return column;
            const nextWidgets = [...(column.widgets || [])];
            const newWidget = {
                id: makeId('widget'),
                type: def.type,
                source: def.source || 'core',
                moduleKey: def.moduleKey || 'core',
                addonKey: def.addonKey || '',
                isActive: true,
                content: deepClone(def.defaultContent || {}),
                settings: deepClone(def.defaultSettings || {}),
            };
            nextWidgets.push(newWidget);
            return { ...column, widgets: nextWidgets };
        });

        setColumns(nextColumns);
    };

    const selectedWidget = (() => {
        if (!selectedWidgetPath) return null;
        const column = columns.find((item) => item.id === selectedWidgetPath.columnId);
        if (!column) return null;
        return (column.widgets || []).find((widget) => widget.id === selectedWidgetPath.widgetId) || null;
    })();

    return (
        <div className="space-y-4">
            <div className="p-3 border rounded space-y-3">
                <h4 className="text-sm font-semibold text-gray-700">Section Layout</h4>
                <div>
                    <label className="text-xs text-gray-500">Width</label>
                    <input
                        type="text"
                        className="w-full border rounded p-2 text-xs"
                        value={layout.width || '100%'}
                        onChange={(e) => setLayoutValue('width', e.target.value)}
                        placeholder="100% or 1200px"
                    />
                </div>
                <div>
                    <label className="text-xs text-gray-500">Column Gap (px)</label>
                    <input
                        type="number"
                        className="w-full border rounded p-2 text-xs"
                        value={layout.gap ?? 20}
                        onChange={(e) => setLayoutValue('gap', Number(e.target.value || 0))}
                    />
                </div>
                <div className="flex items-center justify-between">
                    <div className="text-xs text-gray-500">Columns: {columns.length}</div>
                    <button onClick={addColumn} type="button" className="px-2 py-1 text-xs bg-blue-600 text-white rounded">Add Column</button>
                </div>
            </div>

            <div className="space-y-3">
                {columns.map((column, columnIndex) => (
                    <div key={column.id} className="p-3 border rounded space-y-2">
                        <div className="flex items-center justify-between">
                            <h5 className="text-xs font-semibold text-gray-700">Column {columnIndex + 1}</h5>
                            <button
                                type="button"
                                onClick={() => removeColumn(column.id)}
                                className="text-xs text-red-500"
                                disabled={columns.length <= 1}
                            >
                                Remove
                            </button>
                        </div>
                        <div>
                            <label className="text-xs text-gray-500">Column Width</label>
                            <input
                                type="text"
                                className="w-full border rounded p-2 text-xs"
                                value={column.width || '1fr'}
                                onChange={(e) => updateColumn(column.id, { width: e.target.value })}
                                placeholder="1fr or 300px"
                            />
                        </div>
                        <div>
                            <label className="text-xs text-gray-500">Add Widget</label>
                            <select className="w-full border rounded p-2 text-xs" defaultValue="" onChange={(e) => {
                                if (!e.target.value) return;
                                addWidgetToColumn(column.id, e.target.value);
                                e.target.value = '';
                            }}>
                                <option value="">Select widget type</option>
                                {widgets.map((widget) => (
                                    <option key={widget.type} value={widget.type}>{widget.label}</option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            {(column.widgets || []).length === 0 && <div className="text-[11px] text-gray-400">No widgets in this column.</div>}
                            {(column.widgets || []).map((widget) => (
                                <div key={widget.id} className={`flex items-center justify-between text-xs border rounded p-2 ${selectedWidgetPath?.widgetId === widget.id ? 'border-blue-500 bg-blue-50' : ''}`}>
                                    <button type="button" className="text-left flex-1" onClick={() => setSelectedWidgetPath({ sectionId: section.id, columnId: column.id, widgetId: widget.id })}>
                                        {widget.type}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => removeNestedWidget(column.id, widget.id)}
                                        className="text-red-500"
                                    >
                                        Remove
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            {selectedWidget && (
                <div className="p-3 border rounded space-y-3">
                    <h4 className="text-sm font-semibold text-gray-700">Widget: {selectedWidget.type}</h4>
                    <div>
                        <label className="text-xs text-gray-500">Content (JSON)</label>
                        <textarea
                            rows={8}
                            className="w-full border rounded p-2 text-xs font-mono"
                            value={JSON.stringify(selectedWidget.content || {}, null, 2)}
                            onChange={(e) => {
                                try {
                                    const parsed = JSON.parse(e.target.value);
                                    updateNestedWidgetContent(selectedWidgetPath.columnId, selectedWidgetPath.widgetId, parsed);
                                } catch (error) {
                                    void error;
                                }
                            }}
                        />
                    </div>
                    <div>
                        <label className="text-xs text-gray-500">Settings (JSON)</label>
                        <textarea
                            rows={8}
                            className="w-full border rounded p-2 text-xs font-mono"
                            value={JSON.stringify(selectedWidget.settings || {}, null, 2)}
                            onChange={(e) => {
                                try {
                                    const parsed = JSON.parse(e.target.value);
                                    updateNestedWidgetSettings(selectedWidgetPath.columnId, selectedWidgetPath.widgetId, parsed);
                                } catch (error) {
                                    void error;
                                }
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
