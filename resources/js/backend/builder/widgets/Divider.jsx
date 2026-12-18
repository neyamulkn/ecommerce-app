import { resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

export default function Divider({ data = {}, settings = {}, deviceType }) {
    const divider = settings?.divider || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const fallbackWidth = Number(divider?.lineWidth ?? data?.lineWidth ?? 100) || 100;
    const width = resolveResponsiveNumber(divider?.widthByDevice ?? data?.widthByDevice, activeDevice, fallbackWidth, 5, 100);
    const thickness = Math.max(1, Number(divider?.thickness ?? data?.thickness) || 1);
    const style = ['solid', 'dashed', 'dotted', 'double'].includes(divider?.lineStyle ?? data?.lineStyle) ? (divider?.lineStyle ?? data?.lineStyle) : 'solid';
    const color = String(divider?.color ?? data?.color ?? '#d1d5db').trim() || '#d1d5db';
    const align = ['left', 'right'].includes(divider?.align ?? data?.align) ? (divider?.align ?? data?.align) : 'center';
    const marginTop = Math.max(0, Number(divider?.spaceTop ?? data?.spaceTop ?? 10));
    const marginBottom = Math.max(0, Number(divider?.spaceBottom ?? data?.spaceBottom ?? 10));

    const justify = align === 'left' ? 'flex-start' : (align === 'right' ? 'flex-end' : 'center');

    return (
        <div style={{ display: 'flex', justifyContent: justify, marginTop: `${marginTop}px`, marginBottom: `${marginBottom}px` }}>
            <div
                style={{
                    width: `${width}%`,
                    borderTopWidth: `${thickness}px`,
                    borderTopStyle: style,
                    borderTopColor: color,
                }}
                aria-hidden="true"
            />
        </div>
    );
}
