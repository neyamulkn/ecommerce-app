export const toResponsiveWidth = (width, fallback = '100%') => {
    if (width && typeof width === 'object') return width;
    return { desktop: width || fallback };
};

export const resolveResponsiveValue = (value, deviceType, fallback) => {
    if (value && typeof value === 'object') {
        return value[deviceType] ?? value.desktop ?? value.tablet ?? value.mobile ?? fallback;
    }

    return value ?? fallback;
};
