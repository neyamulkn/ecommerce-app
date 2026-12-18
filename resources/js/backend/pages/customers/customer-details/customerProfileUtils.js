import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";

export const titleCase = (value) => (
    value
        ? value.charAt(0).toUpperCase() + value.slice(1).replace(/[-_]/g, ' ')
        : '—'
);

export function formatDate(value) {
    if (!value) return '—';

    try {
        return adminFormatDate(value);
    } catch {
        return value;
    }
}

export function formatFileSize(bytes) {
    if (!bytes) return '—';
    if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;

    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function splitCustomerName(name) {
    return {
        firstName: String(name || '').trim(),
        lastName: '',
    };
}

export const orderDetailsPath = (order) => (order?.id ? `/admin/ecommerce/orders/${order.id}` : '/admin/ecommerce/orders');
