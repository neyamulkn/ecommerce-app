const DURATION = 350;

/** Leaves the panel in its final state: `collapse show` and visible, or `collapse` and hidden. */
const settle = (element, open) => {
    element.style.height = '';
    element.style.overflow = '';
    element.style.transition = '';
    element.style.display = open ? '' : 'none';
    // Some stylesheets (Tailwind's `collapse` utility) hide an element by its class name; an open panel is always visible.
    element.style.visibility = open ? 'visible' : '';
    element.classList.toggle('show', open);
    element.collapseTimer = null;
};

/** Whether a collapsible panel is open (or opening). */
export const isCollapseOpen = (element) => element.collapseOpen ?? element.classList.contains('show');

/**
 * Opens or closes a panel with a height transition. It does not depend on any stylesheet: the panel hides itself
 * with inline styles, so it also works on pages that are not wrapped in the template's Bootstrap CSS.
 */
export function setCollapse(element, open) {
    if (!element) return;

    const animating = element.collapseTimer != null;

    if (!animating && isCollapseOpen(element) === open) return;

    window.clearTimeout(element.collapseTimer);
    element.collapseOpen = open;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        settle(element, open);

        return;
    }

    // Start from the height the panel has now (nothing when it opens from closed).
    const from = open && !animating ? 0 : element.getBoundingClientRect().height;

    element.style.transition = 'none';
    element.style.overflow = 'hidden';
    element.style.display = 'block';
    element.style.visibility = 'visible';
    element.style.height = `${from}px`;
    element.classList.add('show');
    // Commit the starting height so the next change is animated.
    element.getBoundingClientRect();
    element.style.transition = `height ${DURATION}ms ease`;
    element.style.height = open ? `${element.scrollHeight}px` : '0px';
    element.collapseTimer = window.setTimeout(() => settle(element, open), DURATION);
}
