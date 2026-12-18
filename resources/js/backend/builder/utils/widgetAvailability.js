const normalizeScope = (value) => String(value || '').trim().toLowerCase();

const moduleForBuilderContext = (builderContext = '') => {
    const context = normalizeScope(builderContext);
    const suffix = ['-details', '-listing'].find((candidate) => context.endsWith(candidate));

    return suffix
        ? context.slice(0, -suffix.length)
        : '';
};

export const scopesForBuilderContext = (builderContext = 'page') => {
    const context = normalizeScope(builderContext) || 'page';
    const layoutRegion = context === 'site-header'
        ? 'header'
        : context === 'site-footer'
            ? 'footer'
            : '';
    const scopes = new Set(layoutRegion
        ? [context, layoutRegion, 'layout']
        : ['all', context]);

    if (context.endsWith('-details')) {
        scopes.add('details');
    }

    if (context.endsWith('-listing')) {
        scopes.add('listing');
    }

    return scopes;
};

export const isWidgetAvailableInContext = (widget, builderContext = 'page') => {
    const availableIn = Array.isArray(widget?.availableIn) && widget.availableIn.length
        ? widget.availableIn
        : ['all'];
    const activeScopes = scopesForBuilderContext(builderContext);

    const availableByScope = availableIn
        .map(normalizeScope)
        .some((scope) => activeScopes.has(scope));

    if (!availableByScope) return false;

    const activeModule = moduleForBuilderContext(builderContext);
    const widgetModule = normalizeScope(widget?.moduleKey);
    const isModuleWidget = normalizeScope(widget?.source) === 'module'
        || (widgetModule !== '' && widgetModule !== 'core');

    return !activeModule || !isModuleWidget || widgetModule === activeModule;
};

export const filterWidgetGroupsByContext = (groups = [], builderContext = 'page') => (
    groups
        .map((group) => ({
            ...group,
            widgets: (group.widgets || []).filter((widget) => (
                isWidgetAvailableInContext(widget, builderContext)
            )),
        }))
        .filter((group) => group.widgets.length > 0)
);
