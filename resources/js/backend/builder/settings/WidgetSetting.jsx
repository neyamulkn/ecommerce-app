import { useEffect, useMemo, useState } from 'react';

import SettingsShell from './controls/SettingsShell';
import SettingsTabs from './controls/SettingsTabs';
import { hasStyleSettingComponent } from './style/StyleImport';
import WidgetAdvancedTab from './widget/WidgetAdvancedTab';
import WidgetContentTab from './widget/WidgetContentTab';
import WidgetStyleTab from './widget/WidgetStyleTab';

export default function WidgetSetting({
    selectedWidget,
    darkMode = false,
    onClose,
    actions = {},
}) {
    const [activeTab, setActiveTab] = useState('content');
    const { handleWidgetSettingChange } = actions;
    const hasStyleTab = useMemo(
        () => hasStyleSettingComponent(selectedWidget?.type),
        [selectedWidget?.type]
    );
    const tabs = useMemo(() => ([
        { id: 'content', label: 'Content' },
        ...(hasStyleTab ? [{ id: 'style', label: 'Style' }] : []),
        { id: 'advanced', label: 'Advanced' },
    ]), [hasStyleTab]);

    useEffect(() => {
        if (activeTab === 'style' && !hasStyleTab) {
            setActiveTab('content');
        }
    }, [activeTab, hasStyleTab]);

    return (
        <SettingsShell
            allowExpand
            expandedTabsClassName="max-w-[960px]"
            expandedContentClassName={activeTab === 'content' ? 'max-w-[1440px] sm:px-2 lg:px-4 xl:px-8' : 'max-w-[720px]'}
            title={`Edit ${selectedWidget?.type}`}
            darkMode={darkMode}
            onClose={onClose}
            tabs={(
                <SettingsTabs
                    tabs={tabs}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    darkMode={darkMode}
                />
            )}
        >
            {activeTab === 'content' && (
                <div className="space-y-4">
                    <WidgetContentTab
                        selectedWidget={selectedWidget}
                        darkMode={darkMode}
                        actions={actions}
                        onTabChange={setActiveTab}
                    />
                </div>
            )}

            {activeTab === 'style' && (
                <WidgetStyleTab
                    selectedWidget={selectedWidget}
                    handleWidgetSettingChange={handleWidgetSettingChange}
                />
            )}

            {activeTab === 'advanced' && (
                <WidgetAdvancedTab
                    selectedWidget={selectedWidget}
                    handleWidgetSettingChange={handleWidgetSettingChange}
                />
            )}
        </SettingsShell>
    );
}
