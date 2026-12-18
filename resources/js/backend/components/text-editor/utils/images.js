export const resolveImageUrl = (image) => {
    if (!image) return '';

    if (typeof image === 'string') return image;

    if (Array.isArray(image)) {
        return resolveImageUrl(image[0]);
    }

    return image.url || image.file_url || image.path || image.thumb_url || '';
};

export const applyEditorImageDefaults = (quill) => {
    if (!quill?.root) return;

    quill.root.querySelectorAll('img').forEach((img) => {
        // Editor content can sit far below the viewport in long forms. Keeping
        // saved `loading="lazy"` here may leave the preview blank after reload
        // until the browser decides that the nested editable area is visible.
        img.removeAttribute('loading');
        img.decoding = 'async';
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
    });
};

export const editorHtmlForStorage = (quill) => {
    if (!quill?.root) return '';

    const root = quill.root.cloneNode(true);
    root.querySelectorAll('img').forEach((img) => {
        img.loading = 'lazy';
        img.decoding = 'async';
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
    });

    return root.innerHTML;
};

export const removeDataUriImages = (quill, QuillClass) => {
    if (!quill?.root || !QuillClass) return;

    const imageNodes = Array.from(quill.root.querySelectorAll('img'));

    imageNodes.forEach((imageNode) => {
        const src = String(imageNode.getAttribute('src') || '');
        if (!src.startsWith('data:image/')) return;

        const blot = QuillClass.find(imageNode);
        if (!blot) {
            imageNode.remove();
            return;
        }

        const index = quill.getIndex(blot);
        if (Number.isFinite(index) && index >= 0) {
            quill.deleteText(index, 1, 'silent');
        }
    });
};
