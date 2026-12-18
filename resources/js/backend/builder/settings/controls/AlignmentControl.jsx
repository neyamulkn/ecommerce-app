import { AlignCenter, AlignLeft, AlignRight, Monitor, MonitorSmartphone, TabletSmartphoneIcon } from "lucide-react";

import { useBuilderDevice } from "@backend/contexts/BuilderContext";

const AlignmentControl = ({ label, values = {}, onChange, defaultValue = 'center' }) => {
    const { deviceType } = useBuilderDevice(); // desktop/tablet/mobile
    const currentValue = values[deviceType] || values.desktop || defaultValue;

    const alignments = [
        { value: 'left', label: 'Align left', Icon: AlignLeft },
        { value: 'center', label: 'Align center', Icon: AlignCenter },
        { value: 'right', label: 'Align right', Icon: AlignRight },
    ];

    return (
        <div className="mb-3 rounded py-2">
            <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-gray-600">{label}</span>
                    {deviceType === 'mobile' ? (
                        <MonitorSmartphone className="h-3.5 w-3.5 text-blue-400" />
                    ) : deviceType === 'tablet' ? (
                        <TabletSmartphoneIcon className="h-3.5 w-3.5 text-blue-400" />
                    ) : (
                        <Monitor className="h-3.5 w-3.5 text-blue-400" />
                    )}
                </div>
            </div>

            <div className="grid grid-cols-3 overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-0.5">
                {alignments.map(({ value, label: alignmentLabel, Icon }) => (
                    <button
                        key={value}
                        title={alignmentLabel}
                        type="button"
                        aria-label={alignmentLabel}
                        aria-pressed={currentValue === value}
                        onClick={() => onChange({ ...values, [deviceType]: value })}
                        className={`flex h-8 items-center justify-center rounded text-sm transition-colors ${
                            currentValue === value
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'text-gray-500 hover:bg-white hover:text-gray-800'
                        }`}
                    >
                        <Icon className="h-4 w-4" />
                    </button>
                ))}
            </div>
        </div>
    );
}

export default AlignmentControl;
