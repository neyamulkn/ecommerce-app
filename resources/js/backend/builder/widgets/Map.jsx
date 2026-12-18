import {
    resolveActiveDevice,
    resolveResponsiveNumber,
    resolveResponsiveValue,
} from './helpers/useInlineStyle';

const MAP_TYPE_CODE = {
    roadmap: 'm',
    satellite: 'k',
    terrain: 'p',
    hybrid: 'h',
};

const COLOR_FILTERS = {
    none: 'none',
    grayscale: 'grayscale(100%)',
    dark: 'grayscale(85%) invert(92%) hue-rotate(180deg) contrast(90%) brightness(88%)',
    'high-contrast': 'contrast(145%) saturate(95%)',
    warm: 'sepia(25%) saturate(120%) hue-rotate(-10deg)',
};

const buildMapSrc = (query, zoom, mapType) => {
    const search = encodeURIComponent(String(query || '').trim());
    const safeZoom = Number.isFinite(Number(zoom)) ? Number(zoom) : 13;
    const type = MAP_TYPE_CODE[String(mapType || 'roadmap').toLowerCase()] || MAP_TYPE_CODE.roadmap;

    return `https://www.google.com/maps?q=${search}&z=${safeZoom}&t=${type}&output=embed`;
};

const JUSTIFY_CONTENT = {
    left: 'flex-start',
    center: 'center',
    right: 'flex-end',
};

export default function Map({ data = {}, settings = {}, deviceType }) {
    const map = settings?.map || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const mode = data?.mapMode || 'address';
    const query = data?.query || '';
    const embedUrl = String(data?.embedUrl || '').trim();
    const fallbackWidth = Number(map?.width ?? data?.width) || 100;
    const fallbackHeight = Number(map?.height ?? data?.height) || 320;
    const width = resolveResponsiveNumber(
        map?.widthByDevice ?? data?.widthByDevice,
        activeDevice,
        fallbackWidth,
        20,
        100,
    );
    const height = resolveResponsiveNumber(
        map?.heightByDevice ?? data?.heightByDevice,
        activeDevice,
        fallbackHeight,
        120,
        900,
    );
    const radius = Math.max(0, Number(map?.radius ?? data?.radius) || 0);
    const filter = COLOR_FILTERS[map?.colorPreset ?? data?.colorPreset] || COLOR_FILTERS.none;
    const alignment = resolveResponsiveValue(
        map?.alignment,
        activeDevice,
        'center',
    );

    const src = mode === 'embed'
        ? embedUrl
        : buildMapSrc(query, data?.zoom, data?.mapType);

    return (
        <div
            className="flex w-full"
            style={{ justifyContent: JUSTIFY_CONTENT[alignment] || JUSTIFY_CONTENT.center }}
        >
            <div
                className="max-w-full overflow-hidden"
                style={{
                    width: `${width}%`,
                    height: `${height}px`,
                    borderRadius: `${radius}px`,
                }}
            >
                {String(src).trim() ? (
                    <iframe
                        title={`map-${mode === 'embed' ? 'embed' : query}`}
                        src={src}
                        width="100%"
                        height="100%"
                        className="block border-0"
                        style={{ filter }}
                        loading="lazy"
                        allowFullScreen={data?.allowFullScreen !== false}
                        referrerPolicy="no-referrer-when-downgrade"
                    />
                ) : (
                    <div className="flex h-full min-h-28 items-center justify-center border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500">
                        {mode === 'embed' ? 'Map embed URL not set' : 'Location not set'}
                    </div>
                )}
            </div>
        </div>
    );
}
