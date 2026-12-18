import { Monitor, MonitorSmartphone, TabletSmartphone } from 'lucide-react';

export const defaultVisibility = {
    desktop: true,
    tablet: true,
    mobile: true,
};

export const normalizeVisibility = (value = {}) => ({
    ...defaultVisibility,
    ...(value && typeof value === 'object' ? value : {}),
});

const devices = [
    { key: 'desktop', label: 'Desktop', icon: Monitor },
    { key: 'tablet', label: 'Tablet', icon: TabletSmartphone },
    { key: 'mobile', label: 'Mobile', icon: MonitorSmartphone },
];

export default function VisibilityControl({
    value = {},
    onChange,
    label = 'Responsive Visibility',
}) {
    const visibility = normalizeVisibility(value);

    const toggle = (device) => {
        onChange?.({
            ...visibility,
            [device]: !visibility[device],
        });
    };

    return (
        <div className="space-y-2">
            <label className="text-xs font-medium text-gray-700">{label}</label>

            <div className="grid grid-cols-3 gap-2">
                {devices.map(({ key, label: deviceLabel, icon: Icon }) => {
                    const active = visibility[key] !== false;

                    return (
                        <button
                            key={key}
                            type="button"
                            onClick={() => toggle(key)}
                            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-md border text-xs font-medium transition-colors ${
                                active
                                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                                    : 'border-gray-200 bg-white text-gray-400 hover:border-gray-300'
                            }`}
                            title={`${active ? 'Hide' : 'Show'} on ${deviceLabel}`}
                        >
                            <Icon className="h-4 w-4" />
                            <span>{deviceLabel}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
