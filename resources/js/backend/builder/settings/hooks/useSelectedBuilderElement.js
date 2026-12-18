import { useMemo } from 'react';

import { useBuilder } from '@backend/contexts/BuilderContext';

export default function useSelectedBuilderElement() {
    const {
        sections,
        selectedSection,
        selectedColumnPath,
        selectedWidgetPath,
        clearSelection,
    } = useBuilder();

    const section = useMemo(
        () => sections.find((item) => item.id === selectedSection) || null,
        [sections, selectedSection]
    );

    const column = useMemo(() => {
        if (!section || !selectedColumnPath) return null;
        return (section.columns || []).find((item) => item.id === selectedColumnPath.columnId) || null;
    }, [section, selectedColumnPath]);

    const columnIndex = useMemo(() => {
        if (!section || !selectedColumnPath) return -1;
        return (section.columns || []).findIndex((item) => item.id === selectedColumnPath.columnId);
    }, [section, selectedColumnPath]);

    const widget = useMemo(() => {
        if (!section || !selectedWidgetPath) return null;
        const selectedColumn = (section.columns || []).find((item) => item.id === selectedWidgetPath.columnId);
        if (!selectedColumn) return null;
        return (selectedColumn.widgets || []).find((item) => item.id === selectedWidgetPath.widgetId) || null;
    }, [section, selectedWidgetPath]);

    const type = widget ? 'widget' : (column ? 'column' : (section ? 'section' : null));

    return {
        type,
        section,
        column,
        columnIndex,
        widget,
        selectedColumnPath,
        selectedWidgetPath,
        clearSelection,
    };
}
