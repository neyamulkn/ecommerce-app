import { resolveBuilderLink } from '@/shared/builderLink';

/** Prefill a chat with public package context, including when rendered in the builder. */
export function whatsappEnquiryLink(number, { kind, title, path, details = [] }) {
    const link = resolveBuilderLink({ type: 'whatsapp', value: number });
    if (link === '#') return link;

    const url = path && typeof window !== 'undefined' ? new URL(path, window.location.origin).href : path;
    const message = [
        `Hi, I'd like to know more about this ${kind.toLowerCase()}.`,
        title ? `${kind}: ${title}` : '',
        ...details,
        url ? `Details: ${url}` : '',
    ].filter((line) => typeof line === 'string' && line.trim()).join('\n');

    return `${link}?text=${encodeURIComponent(message)}`;
}
