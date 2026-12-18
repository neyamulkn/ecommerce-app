/** Keep the selection toolbar outside clipped builder panels, sheets and repeaters. */
export default function floatBubbleToolbar(editor) {
    const tooltip = editor.theme.tooltip;
    const portal = document.createElement('div');
    portal.className = 'ql-bubble bubble-editor-popup';
    document.body.append(portal);
    portal.append(tooltip.root);
    tooltip.textbox?.setAttribute('aria-label', 'Link URL');
    portal.querySelectorAll('.ql-toolbar button').forEach((button) => {
        const tool = [...button.classList].find((name) => name.startsWith('ql-'))?.slice(3) || 'Format';
        const label = `${tool.charAt(0).toUpperCase()}${tool.slice(1)}${button.value ? ` ${button.value}` : ''}`;
        button.setAttribute('title', label);
        button.setAttribute('aria-label', label);
    });

    tooltip.position = (reference) => {
        const container = editor.container.getBoundingClientRect();
        const width = tooltip.root.offsetWidth;
        const height = tooltip.root.offsetHeight;
        const center = container.left + reference.left + reference.width / 2;
        const left = Math.max(8, Math.min(window.innerWidth - width - 8, center - width / 2));
        const above = container.top + reference.top - height - 8;
        const top = above >= 8 ? above : container.top + reference.bottom + 8;
        Object.assign(tooltip.root.style, {
            left: `${left}px`,
            top: `${Math.max(8, Math.min(window.innerHeight - height - 8, top))}px`,
            marginTop: '0px',
        });
        return 0;
    };
    const hide = () => tooltip.hide();
    const dismissOutside = (event) => {
        if (!portal.contains(event.target) && !editor.container.contains(event.target)) hide();
    };
    const hideOnScroll = (event) => {
        if (!portal.contains(event.target)) hide();
    };
    const showLinkTitle = (event) => {
        const link = event.target.closest?.('a[href]');
        if (link && editor.root.contains(link)) link.title = link.getAttribute('href');
    };
    editor.root.addEventListener('pointerover', showLinkTitle);
    window.addEventListener('resize', hide);
    document.addEventListener('scroll', hideOnScroll, true);
    document.addEventListener('pointerdown', dismissOutside, true);

    return () => {
        editor.root.removeEventListener('pointerover', showLinkTitle);
        window.removeEventListener('resize', hide);
        document.removeEventListener('scroll', hideOnScroll, true);
        document.removeEventListener('pointerdown', dismissOutside, true);
        portal.remove();
    };
}
