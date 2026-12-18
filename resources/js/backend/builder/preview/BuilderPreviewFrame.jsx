import { Monitor, Smartphone, Tablet, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
    BUILDER_PREVIEW_READY,
    BUILDER_PREVIEW_SECTION_SELECTED,
    BUILDER_PREVIEW_UPDATE,
    isTrustedBuilderPreviewMessage,
} from '@/shared/builderPreviewProtocol';

const devices = [
    { key: 'desktop', label: 'Desktop', width: '100%', Icon: Monitor },
    { key: 'tablet', label: 'Tablet', width: 768, Icon: Tablet },
    { key: 'mobile', label: 'Mobile', width: 390, Icon: Smartphone },
];

export default function BuilderPreviewFrame({
    entity,
    sections,
    page,
    locale,
    deviceType,
    onDeviceTypeChange,
    onClose,
    onSectionSelect,
}) {
    const iframeRef = useRef(null);
    const [isReady, setIsReady] = useState(false);
    const activeDevice = devices.find((device) => device.key === deviceType) || devices[0];

    const sendPreviewUpdate = useCallback(() => {
        const previewWindow = iframeRef.current?.contentWindow;
        if (!isReady || !previewWindow) return;

        previewWindow.postMessage({
            type: BUILDER_PREVIEW_UPDATE,
            payload: {
                sections,
                entity,
                page,
                locale,
                deviceType,
            },
        }, window.location.origin);
    }, [deviceType, entity, isReady, locale, page, sections]);

    useEffect(() => {
        const handleMessage = (event) => {
            const previewWindow = iframeRef.current?.contentWindow;
            if (!isTrustedBuilderPreviewMessage(event, previewWindow)) return;

            if (event.data?.type === BUILDER_PREVIEW_READY) {
                setIsReady(true);
                return;
            }

            if (event.data?.type === BUILDER_PREVIEW_SECTION_SELECTED) {
                onSectionSelect?.(event.data.payload?.sectionId);
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [onSectionSelect]);

    useEffect(() => {
        const timeoutId = window.setTimeout(sendPreviewUpdate, 100);
        return () => window.clearTimeout(timeoutId);
    }, [sendPreviewUpdate]);

    return (
        <div className="flex h-screen min-h-0 flex-col overflow-hidden bg-slate-950">
            <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-slate-900 px-5 text-white">
                <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                        Preview: {page?.name || 'Untitled Page'}
                    </p>
                    <p className="text-xs text-slate-400">
                        Unsaved changes update automatically
                    </p>
                </div>

                <div className="flex items-center rounded-lg border border-white/10 bg-slate-950/70 p-1">
                    {devices.map(({ key, label, Icon }) => (
                        <button
                            key={key}
                            type="button"
                            title={label}
                            aria-label={`${label} preview`}
                            aria-pressed={deviceType === key}
                            onClick={() => onDeviceTypeChange(key)}
                            className={`rounded-md p-2 transition ${
                                deviceType === key
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                        >
                            <Icon size={17} />
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-900 transition hover:bg-slate-100"
                >
                    <X size={16} />
                    Exit preview
                </button>
            </header>

            <div className={`relative min-h-0 flex-1 overflow-auto ${
                deviceType === 'desktop' ? 'p-0' : 'p-5'
            }`}>
                {!isReady && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/80 text-sm text-slate-300">
                        Loading frontend preview…
                    </div>
                )}

                <div
                    className={`mx-auto h-full overflow-hidden bg-white transition-[width] duration-200 ${
                        deviceType === 'desktop'
                            ? 'min-h-full'
                            : 'min-h-[640px] rounded-lg shadow-2xl'
                    }`}
                    style={{
                        width: typeof activeDevice.width === 'number'
                            ? `${activeDevice.width}px`
                            : activeDevice.width,
                        maxWidth: '100%',
                    }}
                >
                    <iframe
                        ref={iframeRef}
                        src="/admin/builder-preview"
                        title={`${page?.name || 'Page'} frontend preview`}
                        className="h-full w-full border-0 bg-white"
                        sandbox="allow-same-origin allow-scripts allow-forms"
                    />
                </div>
            </div>
        </div>
    );
}
