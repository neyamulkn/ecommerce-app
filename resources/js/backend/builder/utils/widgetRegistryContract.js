const normalizeText = (value) => String(value || '').trim();

const isPlainObject = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));

const normalizeFields = (fields) => (Array.isArray(fields) ? fields : []);
const normalizeAvailableIn = (availableIn, fallback = ['all']) => {
    const scopes = (Array.isArray(availableIn) ? availableIn : fallback)
        .map(normalizeText)
        .filter(Boolean);

    return scopes.length ? [...new Set(scopes)] : ['all'];
};

const normalizeWidget = (widget, group, warnings) => {
    const groupId = normalizeText(group?.id);
    const source = normalizeText(widget?.source || group?.source || 'core');
    const type = normalizeText(widget?.type);
    const label = normalizeText(widget?.label);

    if (!type || !label) {
        warnings.push(`Skipped widget in group "${groupId}" because type or label is missing.`);
        return null;
    }

    return {
        ...widget,
        source,
        moduleKey: normalizeText(widget?.moduleKey || group?.moduleKey || (source === 'module' ? groupId : '')),
        addonKey: normalizeText(widget?.addonKey || group?.addonKey || (source === 'addon' ? groupId : '')),
        type,
        label,
        icon: normalizeText(widget?.icon) || 'Box',
        defaultContent: isPlainObject(widget?.defaultContent) ? widget.defaultContent : {},
        defaultSettings: isPlainObject(widget?.defaultSettings) ? widget.defaultSettings : {},
        fields: normalizeFields(widget?.fields),
        availableIn: normalizeAvailableIn(
            widget?.availableIn ?? group?.availableIn,
            source === 'core' ? ['all'] : ['page']
        ),
        supports: isPlainObject(widget?.supports) ? widget.supports : {},
    };
};

const normalizeGroup = (group, warnings) => {
    const id = normalizeText(group?.id);
    const title = normalizeText(group?.title);
    const widgets = Array.isArray(group?.widgets) ? group.widgets : [];

    if (!id || !title) {
        warnings.push('Skipped widget group because id or title is missing.');
        return null;
    }

    const normalizedWidgets = widgets
        .map((widget) => normalizeWidget(widget, group, warnings))
        .filter((widget) => Boolean(widget) && widget.libraryHidden !== true);

    if (normalizedWidgets.length === 0) {
        warnings.push(`Skipped widget group "${id}" because it has no valid widgets.`);
        return null;
    }

    return {
        ...group,
        id,
        title,
        widgets: normalizedWidgets,
    };
};

const warnRegistryIssues = (warnings) => {
    if (warnings.length === 0) return;

    console.warn('[PageBuilder] Widget registry issues:', warnings);
};

const relocateWidgets = (groups) => {
    const relocated = new Map(
        groups.map((group) => [group.id, { ...group, widgets: [] }])
    );

    groups.forEach((group) => {
        group.widgets.forEach((widget) => {
            const targetId = normalizeText(widget?.libraryGroup) || group.id;
            const target = relocated.get(targetId) || {
                id: targetId,
                title: targetId.charAt(0).toUpperCase() + targetId.slice(1),
                widgets: [],
            };

            target.widgets.push(widget);
            relocated.set(targetId, target);
        });
    });

    return [...relocated.values()].filter((group) => group.widgets.length > 0);
};

export const normalizeWidgetGroups = (groups = []) => {
    const warnings = [];
    const normalizedGroups = groups
        .map((group) => normalizeGroup(group, warnings))
        .filter(Boolean);

    warnRegistryIssues(warnings);

    return relocateWidgets(normalizedGroups);
};

export const dedupeWidgetsByType = (widgets) => {
    const seen = new Set();
    const duplicates = new Set();

    const uniqueWidgets = widgets.filter((widget) => {
        if (seen.has(widget.type)) {
            duplicates.add(widget.type);
            return false;
        }

        seen.add(widget.type);
        return true;
    });

    if (duplicates.size > 0) {
        console.warn('[PageBuilder] Duplicate widget types skipped:', [...duplicates]);
    }

    return uniqueWidgets;
};
