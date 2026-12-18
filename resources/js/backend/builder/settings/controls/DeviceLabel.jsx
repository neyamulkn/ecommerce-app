import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

export default function DeviceLabel({ children, className = '' }) {
    const { deviceType } = useBuilderDevice();
    const Icon = deviceType === 'mobile'
        ? MonitorSmartphone
        : (deviceType === 'tablet' ? TabletSmartphoneIcon : Monitor);

    return (
        <label className={`flex items-center gap-1 text-xs text-gray-500 ${className}`}>
            {children}
            <Icon className="h-3 w-3 text-blue-500" />
        </label>
    );
}
