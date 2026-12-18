export const MAX_SECTION_COLUMNS = 12;

export const makeBuilderId = (prefix = 'id') => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return `${prefix}-${crypto.randomUUID()}`;
    }

    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
};

export const deepClone = (value) => {
    if (typeof structuredClone === 'function') {
        return structuredClone(value);
    }

    return JSON.parse(JSON.stringify(value));
};

export const createWidget = (widget) => ({
    id: makeBuilderId('widget'),
    type: widget.type,
    source: widget.source || 'core',
    moduleKey: widget.moduleKey || 'core',
    addonKey: widget.addonKey || '',
    isActive: true,
    content: deepClone(widget.defaultContent || {}),
    settings: deepClone(widget.defaultSettings || {}),
});

export const createSection = (columnWidths = ['100%']) => {
    const safeWidths = Array.isArray(columnWidths) && columnWidths.length > 0
        ? columnWidths.slice(0, MAX_SECTION_COLUMNS)
        : ['100%'];
    const tabletWidth = safeWidths.length === 1 ? '100%' : '50%';

    return {
        id: makeBuilderId('section'),
        isActive: true,
        layout: {
            columns: safeWidths.length,
            widthMode: 'full',
            contentWidthPreset: 'default',
            width: '1152px',
            gap: 10,
            align: 'center',
        },
        settings: {
            background: { type: 'color', color: '#ffffff' },
            padding: {
                desktop: { top: '24px', right: '24px', bottom: '24px', left: '24px' },
                tablet: { top: '20px', right: '20px', bottom: '20px', left: '20px' },
                mobile: { top: '16px', right: '16px', bottom: '16px', left: '16px' },
            },
        },
        columns: safeWidths.map((width) => ({
            id: makeBuilderId('column'),
            width: {
                desktop: width,
                tablet: tabletWidth,
                mobile: '100%',
            },
            widgets: [],
            settings: {
                horizontalAlign: {
                    desktop: 'stretch',
                    tablet: 'stretch',
                    mobile: 'stretch',
                },
            },
        })),
    };
};
