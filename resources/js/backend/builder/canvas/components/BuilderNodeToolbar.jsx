import { GripVertical, Settings } from 'lucide-react';

export default function BuilderNodeToolbar({
    label,
    meta,
    status,
    dragHandleProps = {},
    onSettings,
    primaryAction,
    nodeMenu = null,
    isActive = false,
    isVisible = false,
    isDiscoverable = false,
    placement = 'outside',
}) {
    const PrimaryActionIcon = primaryAction?.icon;
    const toolbarVisible = isVisible || isDiscoverable;
    const isIdleDiscoverable = isDiscoverable && !isVisible;
    const visibilityClass = toolbarVisible
        ? `pointer-events-auto translate-y-0 ${isVisible ? 'opacity-100' : 'opacity-90'}`
        : 'pointer-events-none translate-y-1 opacity-0';
    const controlsVisibilityClass = isVisible
        ? 'max-w-64 opacity-100'
        : 'pointer-events-none max-w-0 opacity-0';
    const appearanceClass = isIdleDiscoverable
        ? 'border-gray-200 bg-white/60 text-gray-500 shadow-none backdrop-blur-sm'
        : `${isActive ? 'bg-blue-700' : 'bg-blue-600'} border-blue-600 text-white shadow-md`;
    const dragHoverClass = isIdleDiscoverable
        ? 'hover:bg-gray-100 hover:text-gray-900'
        : 'hover:bg-white/10';
    const radiusClass = placement === 'inside' ? 'rounded-b-md' : 'rounded-t-md';

    return (
        <div
            className={`relative z-50 inline-flex h-7 w-fit max-w-full items-center overflow-hidden border transition ${radiusClass} ${appearanceClass} ${visibilityClass}`}
        >
            <button
                type="button"
                {...dragHandleProps}
                className={`flex h-full shrink-0 cursor-move items-center border-r border-white/20 px-1.5 transition ${dragHoverClass}`}
                title={`Move ${label}`}
                aria-label={`Move ${label}`}
            >
                <GripVertical className="h-3.5 w-3.5 shrink-0" />
            </button>

            {onSettings ? (
                <button
                    type="button"
                    onClick={onSettings}
                    className={`flex min-w-0 max-w-45 items-center gap-1.5 px-2 py-1 text-left text-xs font-medium transition ${dragHoverClass}`}
                    title={`${label} settings`}
                    aria-label={`${label} settings`}
                >
                    <span className="truncate">{label}</span>
                    <Settings className="h-3.5 w-3.5 shrink-0 opacity-80" />
                </button>
            ) : (
                <span className="min-w-0 max-w-45 truncate px-2 py-1 text-xs font-medium">
                    {label}
                </span>
            )}

            <div
                className={`flex h-full shrink-0 items-center overflow-hidden transition-[max-width,opacity] duration-150 ${controlsVisibilityClass}`}
                aria-hidden={!isVisible}
                inert={!isVisible}
            >
                {status && (
                    <span className="mx-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        {status}
                    </span>
                )}
                {meta && (
                    <span className="border-l border-white/20 px-2 text-[10px] tabular-nums text-blue-100">
                        {meta}
                    </span>
                )}
                {primaryAction && (
                    <button
                        type="button"
                        onClick={primaryAction.onSelect}
                        className="flex h-full items-center border-l border-white/20 px-2 text-blue-50 transition hover:bg-white/15 hover:text-white"
                        title={primaryAction.label}
                        aria-label={primaryAction.label}
                    >
                        {PrimaryActionIcon && <PrimaryActionIcon className="h-3.5 w-3.5" />}
                    </button>
                )}

                {nodeMenu}
            </div>
        </div>
    );
}
