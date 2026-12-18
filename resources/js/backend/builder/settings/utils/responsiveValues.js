export const getResponsiveValue = (value, deviceType, fallback = '') => {
    if (value && typeof value === 'object') {
        return value[deviceType] ?? value.desktop ?? value.tablet ?? value.mobile ?? fallback;
    }
    return value ?? fallback;
};

export const toResponsiveObject = (value) => {
    if (value && typeof value === 'object') return value;
    if (value !== undefined && value !== null && value !== '') return { desktop: value };
    return {};
};

export const parseSizeValue = (raw) => {
    const text = String(raw || '').trim().toLowerCase();
    if (text === 'auto') {
        return { value: 0, unit: 'auto' };
    }

    const unitMatch = text.match(/^(-?\d*\.?\d+)(px|%|fr|vh|vw)$/i);
    if (unitMatch) {
        return { value: Number(unitMatch[1]), unit: unitMatch[2].toLowerCase() };
    }

    const numeric = Number(text.replace(/[^0-9.-]/g, ''));
    return { value: Number.isFinite(numeric) ? numeric : 100, unit: '%' };
};

export const getUnitMax = (unit) => {
    if (unit === 'px') return 2000;
    if (unit === 'fr') return 12;
    return 100;
};
