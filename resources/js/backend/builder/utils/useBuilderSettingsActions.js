import { useCallback, useEffect, useRef } from 'react';

import { useBuilder } from '@backend/contexts/BuilderContext';

const SETTINGS_HISTORY_GROUP_DELAY = 600;

const toResponsiveObject = (value) => {
    if (value && typeof value === 'object') return value;
    if (value !== undefined && value !== null && value !== '') return { desktop: value };
    return {};
};

export default function useBuilderSettingsActions({
    section,
    selectedColumnPath,
    selectedWidgetPath,
}) {
    const { deviceType, saveToHistory, setIsDirty, setSections } = useBuilder();
    const settingsHistoryTimerRef = useRef(null);

    const saveGroupedSettingsHistory = useCallback(() => {
        if (!settingsHistoryTimerRef.current) {
            saveToHistory();
        }

        window.clearTimeout(settingsHistoryTimerRef.current);
        settingsHistoryTimerRef.current = window.setTimeout(() => {
            settingsHistoryTimerRef.current = null;
        }, SETTINGS_HISTORY_GROUP_DELAY);
    }, [saveToHistory]);

    useEffect(() => () => {
        window.clearTimeout(settingsHistoryTimerRef.current);
    }, []);

    const updateSectionState = useCallback((sectionId, updater) => {
        saveGroupedSettingsHistory();
        setSections((prev) => prev.map((item) => (item.id === sectionId ? updater(item) : item)));
        setIsDirty(true);
    }, [saveGroupedSettingsHistory, setIsDirty, setSections]);

    const handleSectionSettingChange = useCallback((key, value) => {
        if (!section) return;

        updateSectionState(section.id, (item) => ({
            ...item,
            settings: { ...(item.settings || {}), [key]: value },
        }));
    }, [section, updateSectionState]);

    const handleSectionContentChange = useCallback((key, value) => {
        if (!section) return;

        updateSectionState(section.id, (item) => ({
            ...item,
            content: { ...(item.content || {}), [key]: value },
        }));
    }, [section, updateSectionState]);

    const handleColumnSettingChange = useCallback((key, value) => {
        if (!section || !selectedColumnPath) return;

        updateSectionState(section.id, (item) => ({
            ...item,
            columns: (item.columns || []).map((column) => {
                if (column.id !== selectedColumnPath.columnId) return column;
                return {
                    ...column,
                    settings: { ...(column.settings || {}), [key]: value },
                };
            }),
        }));
    }, [section, selectedColumnPath, updateSectionState]);

    const updateColumnWidth = useCallback((columnId, value) => {
        if (!section || !columnId) return;

        updateSectionState(section.id, (item) => ({
            ...item,
            columns: (item.columns || []).map((column) => {
                if (column.id !== columnId) return column;
                const current = toResponsiveObject(column.width);
                return {
                    ...column,
                    width: { ...current, [deviceType]: value },
                };
            }),
        }));
    }, [deviceType, section, updateSectionState]);

    const handleColumnWidthChange = useCallback((value) => {
        updateColumnWidth(selectedColumnPath?.columnId, value);
    }, [selectedColumnPath, updateColumnWidth]);

    const handleSectionColumnWidthChange = useCallback((columnId, value) => {
        updateColumnWidth(columnId, value);
    }, [updateColumnWidth]);

    const handleSectionLayoutChange = useCallback((key, value) => {
        if (!section) return;

        updateSectionState(section.id, (item) => ({
            ...item,
            layout: { ...(item.layout || {}), [key]: value },
        }));
    }, [section, updateSectionState]);

    const updateWidget = useCallback((updater) => {
        if (!section || !selectedWidgetPath) return;

        updateSectionState(section.id, (item) => ({
            ...item,
            columns: (item.columns || []).map((column) => {
                if (column.id !== selectedWidgetPath.columnId) return column;
                return {
                    ...column,
                    widgets: (column.widgets || []).map((widget) => {
                        if (widget.id !== selectedWidgetPath.widgetId) return widget;
                        return updater(widget);
                    }),
                };
            }),
        }));
    }, [section, selectedWidgetPath, updateSectionState]);

    const handleWidgetSettingChange = useCallback((key, value) => {
        updateWidget((widget) => ({
            ...widget,
            settings: { ...(widget.settings || {}), [key]: value },
        }));
    }, [updateWidget]);

    const handleWidgetContentChange = useCallback((key, value) => {
        updateWidget((widget) => ({
            ...widget,
            content: { ...(widget.content || {}), [key]: value },
        }));
    }, [updateWidget]);

    return {
        handleColumnSettingChange,
        handleColumnWidthChange,
        handleSectionColumnWidthChange,
        handleSectionContentChange,
        handleSectionLayoutChange,
        handleSectionSettingChange,
        handleWidgetContentChange,
        handleWidgetSettingChange,
    };
}
