import { Suspense } from 'react';

import { getStyleSettingComponent } from '../style/StyleImport';

export default function WidgetStyleTab({
    selectedWidget,
    handleWidgetSettingChange,
}) {
    const WidgetSpecificStyle = getStyleSettingComponent(selectedWidget?.type);
    const settings = selectedWidget?.settings || {};

    return (
        <div className="space-y-4">
            {WidgetSpecificStyle ? (
                <Suspense fallback={<div className="text-xs text-gray-400">Loading style settings...</div>}>
                    <WidgetSpecificStyle
                        settings={settings}
                        content={selectedWidget?.content || {}}
                        onChange={handleWidgetSettingChange}
                    />
                </Suspense>
            ) : (
                <p className="text-gray-400 italic">No widget-specific style settings</p>
            )}
        </div>
    );
}
