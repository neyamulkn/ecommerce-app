export function scrollToDetailsSection(event, id, navigationSelector = '.home1-inner-page-navigation-wrap') {
    if (event && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return false;
    const target = document.getElementById(id);
    if (!target) return false;
    event?.preventDefault();
    const header = document.querySelector('header.header-area');
    const navigation = document.querySelector(navigationSelector);
    window.scrollTo({
        top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - (header?.offsetHeight || 0) - (navigation?.offsetHeight || 0) - 12),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
    return true;
}
