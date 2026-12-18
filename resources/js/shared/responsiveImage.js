// Lighter copies made by app/Services/Media/ImageVariantService.php; keep the widths and folders in step with it.
// Images stored elsewhere (a cloud bucket, another site) have no copies and are used exactly as given.
const WIDTHS = [320, 640, 960, 1280, 1920];
const LOCAL_IMAGE = /^\/(storage|upload|themes|assets\/images)\/.+\.(jpe?g|png|webp)$/i;
const COPY_IN_STYLE = /\/image-cache\/\d+(\/[^"')]+?)\.webp/g;

// Listing cards: full width on a phone, about 320px in the desktop grid, sharp on high-density screens.
export const CARD_IMAGE_SIZES = 'auto, (max-width: 767px) 100vw, 320px';
export const CARD_IMAGE_WIDTHS = [320, 640, 960];

const localPath = (src) => {
    try {
        const url = new URL(String(src || ''), globalThis.location?.origin);
        if (url.origin !== globalThis.location?.origin) return null;
        const path = url.pathname;
        return LOCAL_IMAGE.test(decodeURI(path)) && !path.includes('..') ? path : null;
    } catch {
        return null;
    }
};

const copyUrl = (path, width) => `/image-cache/${width}${path}.webp`;

// React ignores an error that arrives while the page is still being put on screen, so that case is checked here.
const retryIfAlreadyFailed = (image) => {
    if (image?.complete && image.currentSrc && !image.naturalWidth) image.removeAttribute('srcset');
};

/**
 * Props for an <img>: the browser picks the copy that fits. Spread them after `loading="lazy"`.
 * `sizes` is the width the image is shown at; "auto" uses the real width where the browser supports it.
 * If copies cannot be reached on this server, the image falls back to the original instead of showing broken.
 */
export const responsiveImageProps = (src, { sizes = 'auto, 100vw', widths = WIDTHS } = {}) => {
    const path = localPath(src);
    if (!path) return { src };

    return {
        srcSet: widths.map((width) => `${copyUrl(path, width)} ${width}w`).join(', '),
        sizes,
        src,
        ref: retryIfAlreadyFailed,
        onError: (event) => {
            event.currentTarget.removeAttribute('srcset');
        },
    };
};

// A background cannot report a failed image, so the first one is tried once per page. Some server setups answer
// image addresses themselves and never let a copy be made; backgrounds then go back to their originals.
let copiesChecked = false;
let copiesUnavailable = false;

const checkCopies = (url) => {
    if (copiesChecked || typeof Image === 'undefined') return;
    copiesChecked = true;
    const probe = new Image();
    probe.onerror = () => {
        copiesUnavailable = true;
        document.querySelectorAll('[style*="/image-cache/"]').forEach((element) => {
            element.setAttribute('style', element.getAttribute('style').replace(COPY_IN_STYLE, '$1'));
        });
    };
    probe.src = url;
};

/** A background photo at the size of this screen. */
export const backgroundImageUrl = (src) => {
    const path = localPath(src);
    if (!path || copiesUnavailable) return src;

    const wanted = (globalThis.innerWidth || 1920) * Math.min(globalThis.devicePixelRatio || 1, 2);
    const url = copyUrl(path, WIDTHS.find((width) => width >= wanted) || WIDTHS[WIDTHS.length - 1]);
    checkCopies(url);

    return url;
};
