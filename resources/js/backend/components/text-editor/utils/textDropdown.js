export const TEXT_STYLES = {
    text: 'Normal Text', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3',
    ordered: 'Numbered List', bullet: 'Bulleted List',
};

export function applyTextStyle(value) {
    if (!Object.hasOwn(TEXT_STYLES, value)) return;
    const range = this.quill.getSelection(true);
    if (!range) return;
    this.quill.formatLine(range.index, range.length, {
        header: /^h[1-3]$/.test(value) ? Number(value.slice(1)) : false,
        list: ['ordered', 'bullet'].includes(value) ? value : false,
    }, 'user');
    this.quill.setSelection(range.index, range.length, 'silent');
}

export function setupTextDropdown(editor) {
    const picker = editor.getModule('toolbar')?.container.querySelector('.ql-picker.ql-block');
    if (!picker) return () => {};
    const label = picker.querySelector('.ql-picker-label');
    const items = picker.querySelectorAll('.ql-picker-item');
    label.setAttribute('aria-label', 'Text style');
    label.setAttribute('title', 'Text style');
    items.forEach((item) => {
        const title = TEXT_STYLES[item.getAttribute('data-value')];
        item.setAttribute('data-label', title);
        item.setAttribute('aria-label', title);
    });
    const sync = () => {
        const format = editor.getFormat();
        const active = format.list === 'ordered' || format.list === 'bullet'
            ? format.list : [1, 2, 3].includes(format.header) ? `h${format.header}` : 'text';
        label.setAttribute('data-label', 'Text');
        items.forEach((item) => item.classList.toggle('ql-selected', item.getAttribute('data-value') === active));
    };
    const placeMenu = () => {
        const bounds = label.getBoundingClientRect();
        picker.classList.toggle('opens-below', bounds.top < 220);
        const menu = picker.querySelector('.ql-picker-options');
        menu.style.left = bounds.right < 178 ? '0' : 'auto';
        menu.style.right = bounds.right < 178 ? 'auto' : '0';
    };
    label.addEventListener('mousedown', placeMenu);
    label.addEventListener('keydown', placeMenu);
    editor.on('editor-change', sync);
    sync();

    return () => {
        editor.off('editor-change', sync);
        label.removeEventListener('mousedown', placeMenu);
        label.removeEventListener('keydown', placeMenu);
    };
}
