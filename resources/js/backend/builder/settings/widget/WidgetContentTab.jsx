import { arrayMove } from '@dnd-kit/sortable';
import { Suspense, useMemo } from 'react';

import useWidgetRegistry from '../../utils/useWidgetRegistry';
import { getContentSettingComponent } from '../contents/ContentImport';
import DynamicContentForm from '../contents/DynamicContentForm';

export default function WidgetContentTab({
    selectedWidget,
    darkMode = false,
    actions = {},
    onTabChange,
}) {
    const { getWidgetConfig } = useWidgetRegistry();
    const { handleWidgetContentChange = () => {}, handleWidgetSettingChange = () => {} } = actions;

    const widgetConfig = useMemo(
        () => (selectedWidget?.type ? getWidgetConfig(selectedWidget.type) : null),
        [getWidgetConfig, selectedWidget?.type]
    );

    const resolvedContent = useMemo(() => ({
        ...(widgetConfig?.defaultContent || {}),
        ...(selectedWidget?.content || {}),
    }), [selectedWidget?.content, widgetConfig?.defaultContent]);

    const targetForSettings = useMemo(() => ({
        widget_type: selectedWidget?.type,
        content: resolvedContent,
        settings: selectedWidget?.settings || {},
    }), [resolvedContent, selectedWidget?.settings, selectedWidget?.type]);

    const dynamicFields = widgetConfig?.fields || [];
    const SettingComponent = selectedWidget ? getContentSettingComponent(selectedWidget.type) : null;

    const handleDynamicFieldChange = (path, nextValue) => {
        const keyPath = String(path || '').split('.').filter(Boolean);
        if (keyPath.length === 0) return;

        if (keyPath.length === 1) {
            handleWidgetContentChange(keyPath[0], nextValue);
            return;
        }

        const [rootKey, ...rest] = keyPath;
        const rootValue = resolvedContent?.[rootKey] && typeof resolvedContent[rootKey] === 'object'
            ? { ...resolvedContent[rootKey] }
            : {};

        let cursor = rootValue;
        for (let i = 0; i < rest.length - 1; i += 1) {
            const nextKey = rest[i];
            cursor[nextKey] = cursor[nextKey] && typeof cursor[nextKey] === 'object' ? { ...cursor[nextKey] } : {};
            cursor = cursor[nextKey];
        }
        cursor[rest[rest.length - 1]] = nextValue;

        handleWidgetContentChange(rootKey, rootValue);
    };

    const addNestedItem = (arrayKey, defaultItem = {}) => {
        const items = [...(resolvedContent?.[arrayKey] || [])];
        handleWidgetContentChange(arrayKey, [...items, defaultItem]);
    };

    const updateNestedField = (arrayKey, index, field, value) => {
        const items = [...(resolvedContent?.[arrayKey] || [])];
        items[index] = { ...items[index], [field]: value };
        handleWidgetContentChange(arrayKey, items);
    };

    const removeNestedItem = (arrayKey, index) => {
        const items = [...(resolvedContent?.[arrayKey] || [])];
        items.splice(index, 1);
        handleWidgetContentChange(arrayKey, items);
    };

    const handleItemSorting = (event, arrayKey, items) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        handleWidgetContentChange(arrayKey, arrayMove(items, active.id, over.id));
    };

    if (dynamicFields.length > 0) {
        return (
            <Suspense fallback={<div className="text-xs text-gray-400">Loading settings...</div>}>
                <DynamicContentForm
                    fields={dynamicFields}
                    values={resolvedContent}
                    onFieldChange={handleDynamicFieldChange}
                    darkMode={darkMode}
                    fieldType={widgetConfig?.fieldType}
                />
            </Suspense>
        );
    }

    if (SettingComponent) {
        return (
            <Suspense fallback={<div className="text-xs text-gray-400">Loading settings...</div>}>
                <SettingComponent
                    section={targetForSettings}
                    handleContentChange={handleWidgetContentChange}
                    handleSettingChange={handleWidgetSettingChange}
                    addNestedItem={addNestedItem}
                    updateNestedField={updateNestedField}
                    removeNestedItem={removeNestedItem}
                    handleItemSorting={handleItemSorting}
                    onTabChange={onTabChange}
                />
            </Suspense>
        );
    }

    return <p className="text-gray-400 italic">No widget content settings</p>;
}
