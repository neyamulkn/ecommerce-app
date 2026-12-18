export const BUILDER_LINK_TYPES = [
    { value: 'email', label: 'Email', icon: 'Mail' },
    { value: 'phone', label: 'Phone', icon: 'Phone' },
    { value: 'whatsapp', label: 'WhatsApp', icon: 'MessageCircle' },
    { value: 'internal', label: 'Internal Page', icon: 'Link2' },
    { value: 'external', label: 'External URL', icon: 'ExternalLink' },
    { value: 'file', label: 'File / Download', icon: 'Download' },
];

const SAFE_LINK_PATTERN = /^(#|\/(?!\/)|https?:\/\/|mailto:|tel:)/i;

const cleanValue = (value) => String(value || '').trim();

const safeDirectLink = (value) => {
    const link = cleanValue(value);

    return SAFE_LINK_PATTERN.test(link) ? link : '#';
};

const externalLink = (value) => {
    const link = cleanValue(value);
    if (!link) return '#';
    if (/^https?:\/\//i.test(link)) return link;
    if (/^[\w.-]+\.[a-z]{2,}(?:[/?#].*)?$/i.test(link)) return `https://${link}`;

    return '#';
};

const emailLink = (value) => {
    const email = cleanValue(value).replace(/^mailto:/i, '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '#';

    return `mailto:${email}`;
};

const phoneLink = (value) => {
    const phone = cleanValue(value).replace(/^tel:/i, '').replace(/[^\d+*#,;]/g, '');

    return /\d/.test(phone) ? `tel:${phone}` : '#';
};

const whatsappLink = (value) => {
    const digits = cleanValue(value)
        .replace(/^https?:\/\/(?:api\.)?wa\.me\//i, '')
        .replace(/\D/g, '');

    return digits ? `https://wa.me/${digits}` : '#';
};

export const getBuilderLinkType = (type) => (
    BUILDER_LINK_TYPES.find((option) => option.value === type)
    || BUILDER_LINK_TYPES.find((option) => option.value === 'external')
);

export const resolveBuilderLink = ({ type = 'other', value = '' } = {}) => {
    switch (type) {
        case 'email':
            return emailLink(value);
        case 'phone':
            return phoneLink(value);
        case 'whatsapp':
            return whatsappLink(value);
        case 'internal': {
            const link = cleanValue(value);
            return link.startsWith('/') && !link.startsWith('//') ? link : '#';
        }
        case 'external':
            return externalLink(value);
        case 'file':
        case 'other':
        default:
            return safeDirectLink(value);
    }
};

export const resolveBuilderLinkIcon = ({ type = 'external', iconMode = 'auto', iconName = '' } = {}) => {
    if (iconMode === 'none') return '';
    if (iconMode === 'custom') return cleanValue(iconName);

    return getBuilderLinkType(type).icon;
};

export const getBuilderLinkItems = (content = {}) => (
    Array.isArray(content.items) ? content.items
        : [content.label, content.typeLabel, content.value, content.image, content.iconName].some((value) => String(value || '').trim()) ? [content] : []
);

export const getBuilderLinkVisual = (item = {}) => {
    if (item.visualType === 'none') return { type: 'none', value: '' };
    if (item.visualType === 'image') return { type: 'image', value: String(item.image || '').trim() };

    return {
        type: 'icon',
        value: resolveBuilderLinkIcon({
            type: item.linkType,
            iconMode: item.iconMode || (['external', 'file'].includes(item.linkType) ? 'custom' : 'auto'),
            iconName: item.iconMode === 'custom' ? item.iconName : item.iconName || getBuilderLinkType(item.linkType).icon,
        }),
    };
};
