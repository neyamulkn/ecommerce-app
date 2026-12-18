export const BUILDER_PREVIEW_READY = 'gofly:builder-preview:ready';
export const BUILDER_PREVIEW_UPDATE = 'gofly:builder-preview:update';
export const BUILDER_PREVIEW_SECTION_SELECTED = 'gofly:builder-preview:section-selected';

export const isTrustedBuilderPreviewMessage = (event, expectedWindow = null) => (
    event.origin === window.location.origin
    && (!expectedWindow || event.source === expectedWindow)
);
