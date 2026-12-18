export const SECTION_WIDTH_MODE = {
    FULL: 'full',
    BOXED: 'boxed',
};

export const SECTION_CONTENT_WIDTH_PRESET = {
    DEFAULT: 'default',
    FULL: 'full',
    CUSTOM: 'custom',
};

export const DEFAULT_SECTION_CONTENT_WIDTH = 1152;

export const resolveSectionWidthMode = (layout = {}) => (
    layout.widthMode === SECTION_WIDTH_MODE.BOXED
        ? SECTION_WIDTH_MODE.BOXED
        : SECTION_WIDTH_MODE.FULL
);

export const resolveSectionContentWidthPreset = (layout = {}) => {
    const preset = layout.contentWidthPreset;

    if (
        resolveSectionWidthMode(layout) === SECTION_WIDTH_MODE.BOXED
        && preset === SECTION_CONTENT_WIDTH_PRESET.FULL
    ) {
        return SECTION_CONTENT_WIDTH_PRESET.DEFAULT;
    }

    if (Object.values(SECTION_CONTENT_WIDTH_PRESET).includes(preset)) {
        return preset;
    }

    // Sections created before presets existed keep their configured width.
    return SECTION_CONTENT_WIDTH_PRESET.CUSTOM;
};

export const resolveSectionContentWidth = (layout = {}, configuredWidth = '100%') => {
    const preset = resolveSectionContentWidthPreset(layout);

    if (preset === SECTION_CONTENT_WIDTH_PRESET.DEFAULT) {
        return `min(100%, var(--builder-content-width, ${DEFAULT_SECTION_CONTENT_WIDTH}px))`;
    }

    if (preset === SECTION_CONTENT_WIDTH_PRESET.FULL) return '100%';

    return configuredWidth || '100%';
};

export const splitSectionSettings = (settings = {}) => {
    const { margin, ...surfaceSettings } = settings || {};

    return {
        spacingSettings: margin ? { margin } : {},
        surfaceSettings,
    };
};

export const getSectionAlignStyles = (align = 'center') => {
    if (align === 'left') {
        return { marginLeft: 0, marginRight: 'auto' };
    }

    if (align === 'right') {
        return { marginLeft: 'auto', marginRight: 0 };
    }

    return { marginLeft: 'auto', marginRight: 'auto' };
};

export const getSectionWidthStyles = ({
    mode,
    width,
    align,
}) => {
    const isBoxed = mode === SECTION_WIDTH_MODE.BOXED;
    const alignStyles = getSectionAlignStyles(align);

    return {
        surface: {
            width: isBoxed ? width : '100%',
            maxWidth: '100%',
            boxSizing: 'border-box',
            ...(isBoxed ? alignStyles : {}),
        },
        content: {
            width: isBoxed ? '100%' : width,
            maxWidth: '100%',
            boxSizing: 'border-box',
            ...(!isBoxed ? alignStyles : {}),
        },
    };
};
