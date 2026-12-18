import { resolveTypographyStyle } from './helpers/typographyStyle';

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

export default function Heading({ data = {}, settings = {}, deviceType }) {
    const tag = String(data?.tag || 'h2').toLowerCase();
    const SafeTag = HEADING_TAGS.has(tag) ? tag : 'h2';
    const text = data?.text || 'Heading';
    const link = String(data?.link || '').trim();
    const style = resolveTypographyStyle(settings, deviceType, {
        color: '#111827',
        fontSize: 32,
        fontWeight: 700,
        lineHeight: 1.2,
    });

    const content = <SafeTag className="m-0" style={style}>{text}</SafeTag>;

    if (!link) {
        return <div>{content}</div>;
    }

    return (
        <a href={link} className="inline-block no-underline">
            {content}
        </a>
    );
}
