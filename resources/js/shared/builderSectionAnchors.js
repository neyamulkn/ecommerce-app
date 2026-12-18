/** Stable DOM target, independent of section order, title and editable CSS IDs. */
export const getBuilderSectionAnchorId = (sectionId) => (
    sectionId === undefined || sectionId === null || sectionId === ''
        ? undefined
        : `section-${encodeURIComponent(String(sectionId))}`
);

export const getNavigationItemAnchor = (item) => {
    const mode = item.targetType || (item.sectionId ? 'section' : 'custom');
    if (mode === 'section') {
        const id = getBuilderSectionAnchorId(item.sectionId);
        return id ? `#${encodeURIComponent(id)}` : '';
    }
    return String(item.anchor || '').trim();
};
