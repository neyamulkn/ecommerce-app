import { deepClone, makeBuilderId, MAX_SECTION_COLUMNS } from '../canvas/utils/builderFactory';

export const builderNodeLabel = (node, fallback) => (
    typeof node?.settings?.adminLabel === 'string' ? node.settings.adminLabel.trim() : ''
) || fallback;
export const isBuilderNodeHidden = (node) => node?.isActive === false || node?.settings?.isHidden === true;

export const findBuilderNode = (sections, target) => {
    const section = sections.find((item) => item.id === target.sectionId);
    if (target.type === 'section') return section;
    const column = section?.columns?.find((item) => item.id === target.columnId);
    if (target.type === 'column') return column;
    return column?.widgets?.find((item) => item.id === target.widgetId);
};

export const duplicateBuilderNode = (node, type) => {
    const copy = deepClone(node);
    copy.id = makeBuilderId(type);
    delete copy._builder;
    if (copy.settings?.adminLabel) copy.settings.adminLabel = `${copy.settings.adminLabel} copy`.slice(0, 100);
    if (Array.isArray(copy.columns)) {
        copy.columns = copy.columns.map((column) => duplicateBuilderNode(column, 'column'));
    }
    if (Array.isArray(copy.widgets)) {
        copy.widgets = copy.widgets.map((widget) => duplicateBuilderNode(widget, 'widget'));
    }
    if (Array.isArray(copy.content?.columns)) {
        copy.content.columns = copy.content.columns.map((column) => duplicateBuilderNode(column, 'column'));
    }
    return copy;
};

// All canvas and settings menus use the same immutable updates and history entry.
export const applyBuilderNodeAction = (sections, target, action, value) => {
    const section = sections.find((item) => item.id === target.sectionId);
    if (!section || section._builder?.read_only) return sections;
    const node = findBuilderNode(sections, target);
    if (!node) return sections;
    if (action === 'duplicate' && target.type === 'column' && section.columns.length >= MAX_SECTION_COLUMNS) return sections;

    const updateList = (items, id) => items.flatMap((item) => {
        if (item.id !== id) return [item];
        if (action === 'remove') return [];
        if (action === 'duplicate') return [item, duplicateBuilderNode(item, target.type)];
        if (action === 'rename') {
            const label = String(value || '').trim().slice(0, 100);
            const settings = { ...item.settings };
            if (label) settings.adminLabel = label;
            else delete settings.adminLabel;
            return [{ ...item, settings }];
        }
        if (action === 'visibility') {
            const settings = { ...item.settings };
            if (isBuilderNodeHidden(item)) delete settings.isHidden;
            else settings.isHidden = true;
            return [{ ...item, ...(item.isActive === false ? { isActive: true } : {}), settings }];
        }
        if (action === 'reset' && target.type === 'section' && value) {
            return [{ ...deepClone(value), _builder: { ...item._builder, overridden: false } }];
        }
        return [item];
    });

    if (target.type === 'section') return updateList(sections, target.sectionId);
    return sections.flatMap((item) => {
        if (item.id !== target.sectionId) return [item];
        if (target.type === 'column') {
            const columns = updateList(item.columns || [], target.columnId);
            if (columns.length === 0) return [];
            return [{
                ...item,
                columns,
                ...(action === 'duplicate' || action === 'remove'
                    ? { layout: { ...item.layout, columns: columns.length } }
                    : {}),
            }];
        }
        return [{
            ...item,
            columns: (item.columns || []).map((column) => column.id === target.columnId
                ? { ...column, widgets: updateList(column.widgets || [], target.widgetId) }
                : column),
        }];
    });
};
