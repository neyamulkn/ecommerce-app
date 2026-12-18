const titleText = (value) => typeof value === 'string'
    ? value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 100)
    : '';

/** Editor-only choices. Never ship the section tree to the navigation widget. */
export const getSectionNavigationOptions = (sections, navigationId) => sections.flatMap((section, index) => {
    const columns = section.columns || section.content?.columns || [];
    const widgets = columns.flatMap((column) => column.widgets || []);
    if (!section.id || section.id === navigationId || widgets.some((widget) => widget.id === navigationId)) return [];
    const heading = widgets.map((widget) => (
        titleText(widget.settings?.adminLabel)
        || titleText(widget.content?.title)
        || titleText(widget.content?.heading)
        || titleText(widget.content?.text)
    )).find(Boolean);
    const label = titleText(section.settings?.adminLabel)
        || titleText(section.content?.title)
        || heading
        || `Section ${index + 1}`;
    return [{
        id: String(section.id),
        label,
        position: index + 1,
        hidden: section.isActive === false || section.settings?.isHidden === true,
    }];
});
