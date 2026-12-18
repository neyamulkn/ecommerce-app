import { resolveTypographyStyle } from './helpers/typographyStyle';

const normalizeItems = (value) => {
    if (!value) return [];

    return String(value)
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean);
};

export default function List({ data = {}, settings = {}, deviceType }) {
    const items = normalizeItems(data?.itemsRaw);
    const ordered = Boolean(data?.ordered);
    const style = resolveTypographyStyle(settings, deviceType, {
        color: '#374151',
        fontSize: 16,
        fontWeight: 400,
        lineHeight: 1.7,
    });

    if (items.length === 0) {
        return <p className="text-sm text-gray-500">No list items yet.</p>;
    }

    if (ordered) {
        return (
            <ol className="m-0 list-decimal pl-5">
                {items.map((item, index) => (
                    <li key={`${item}-${index}`} className="mb-1" style={style}>{item}</li>
                ))}
            </ol>
        );
    }

    return (
        <ul className="m-0 list-disc pl-5">
            {items.map((item, index) => (
                <li key={`${item}-${index}`} className="mb-1" style={style}>{item}</li>
            ))}
        </ul>
    );
}
