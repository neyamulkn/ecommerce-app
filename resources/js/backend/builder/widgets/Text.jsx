import { resolveTypographyStyle } from './helpers/typographyStyle';

export default function Text({ data = {}, settings = {}, deviceType }) {
    const text = String(data?.text || 'Add your text content here.');
    const style = resolveTypographyStyle(settings, deviceType, {
        color: '#374151',
        fontSize: 16,
        fontWeight: 400,
        lineHeight: 1.75,
    });

    return (
        <p className="m-0 whitespace-pre-line" style={style}>{text}</p>
    );
}
