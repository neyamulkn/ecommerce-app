import { useState } from 'react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import AnimationControl from './controls/AnimationControl';
import BackgroundControl from './controls/BackgroundControl';
import BorderControl from './controls/BorderControl';
import DeveloperToolsControl from './controls/DeveloperToolsControl';
import DeviceLabel from './controls/DeviceLabel';
import GroupHeader from './controls/GroupHeader';
import RangeControl from './controls/RangeControl';
import ResponsiveBoxControl from './controls/ResponsiveBoxControl';
import SettingsShell from './controls/SettingsShell';
import SettingsTabs from './controls/SettingsTabs';
import SizeUnitControl from './controls/SizeUnitControl';
import { getResponsiveValue, toResponsiveObject } from './utils/responsiveValues';

const tabs = [
    { id: 'layout', label: 'Layout' },
    { id: 'style', label: 'Style' },
];

const verticalAlignOptions = [
    { value: 'start', label: 'Top' },
    { value: 'center', label: 'Middle' },
    { value: 'end', label: 'Bottom' },
];

const horizontalAlignOptions = [
    { value: 'stretch', label: 'Stretch' },
    { value: 'start', label: 'Left' },
    { value: 'center', label: 'Center' },
    { value: 'end', label: 'Right' },
];

export default function ColumnSetting({
    column,
    columnIndex,
    darkMode = false,
    onClose,
    actions = {},
}) {
    const [activeTab, setActiveTab] = useState('layout');
    const { deviceType } = useBuilderDevice();
    const {
        handleColumnSettingChange,
        handleColumnWidthChange,
    } = actions;
    const settings = column?.settings || {};
    const updateResponsiveSetting = (key, value) => {
        handleColumnSettingChange(key, {
            ...toResponsiveObject(settings?.[key]),
            [deviceType]: value,
        });
    };

    return (
        <SettingsShell
            title={`Edit Column ${columnIndex + 1}`}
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
            {activeTab === 'layout' && (
                <div className="space-y-2">
                    <GroupHeader title="Column Box">
                        <SizeUnitControl
                            label="Column Width"
                            value={getResponsiveValue(column?.width, deviceType, '100%')}
                            onChange={handleColumnWidthChange}
                            className="mb-4"
                        />

                        <RangeControl
                            label={<DeviceLabel>Min Height</DeviceLabel>}
                            value={Number(getResponsiveValue(settings?.minHeight, deviceType, 0)) || 0}
                            min={0}
                            max={900}
                            suffix="px"
                            onChange={(value) => updateResponsiveSetting('minHeight', value)}
                        />

                        <RangeControl
                            label={<DeviceLabel>Widget Gap</DeviceLabel>}
                            value={Number(getResponsiveValue(settings?.widgetGap, deviceType, 0)) || 0}
                            min={0}
                            max={100}
                            suffix="px"
                            onChange={(value) => updateResponsiveSetting('widgetGap', value)}
                        />
                    </GroupHeader>

                    <GroupHeader title="Content Position">
                        <DeviceLabel className="mb-2">Content Flow</DeviceLabel>
                        <div className="mb-3 grid grid-cols-2 overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-0.5">
                            {[
                                { value: 'column', label: 'Stack' },
                                { value: 'row', label: 'Row' },
                            ].map((option) => {
                                const active = getResponsiveValue(settings?.widgetDirection, deviceType, 'column') === option.value;

                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        title={option.label}
                                        aria-pressed={active}
                                        onClick={() => updateResponsiveSetting('widgetDirection', option.value)}
                                        className={`h-8 rounded text-xs font-medium transition-colors ${active ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:bg-white hover:text-gray-800'}`}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>

                        <DeviceLabel className="mb-2">Vertical Position</DeviceLabel>
                        <div className="grid grid-cols-3 overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-0.5">
                            {verticalAlignOptions.map((option) => {
                                const current = getResponsiveValue(settings?.verticalAlign, deviceType, 'start');
                                const active = current === option.value;

                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        title={option.label}
                                        aria-pressed={active}
                                        onClick={() => updateResponsiveSetting('verticalAlign', option.value)}
                                        className={`flex h-8 items-center justify-center rounded text-xs font-medium transition-colors ${
                                            active
                                                ? 'bg-blue-600 text-white shadow-sm'
                                                : 'text-gray-500 hover:bg-white hover:text-gray-800'
                                        }`}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>

                        <DeviceLabel className="mb-2 mt-3">Position when columns stack</DeviceLabel>
                        <div className="grid grid-cols-2 overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-0.5">
                            {[
                                { value: 'default', label: 'In order' },
                                { value: 'first', label: 'Show first' },
                            ].map((option) => {
                                const active = getResponsiveValue(settings?.order, deviceType, 'default') === option.value;

                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        title={option.label}
                                        aria-pressed={active}
                                        onClick={() => updateResponsiveSetting('order', option.value)}
                                        className={`flex h-8 items-center justify-center rounded text-xs font-medium transition-colors ${active ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:bg-white hover:text-gray-800'}`}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>

                        <DeviceLabel className="mb-2 mt-3">Horizontal Position</DeviceLabel>
                        <div className="grid grid-cols-4 overflow-hidden rounded-md border border-gray-200 bg-gray-50 p-0.5">
                            {horizontalAlignOptions.map((option) => {
                                const current = getResponsiveValue(settings?.horizontalAlign, deviceType, 'stretch');
                                const active = current === option.value;

                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        title={option.label}
                                        aria-pressed={active}
                                        onClick={() => updateResponsiveSetting('horizontalAlign', option.value)}
                                        className={`flex h-8 items-center justify-center rounded text-xs font-medium transition-colors ${active ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:bg-white hover:text-gray-800'}`}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>
                    </GroupHeader>
                </div>
            )}

            {activeTab === 'style' && (
                <div className="space-y-2">
                    <GroupHeader title="Column Background">
                        <BackgroundControl
                            value={typeof column?.settings?.background === 'string'
                                ? { type: 'color', color: column.settings?.background }
                                : (column?.settings?.background || {})}
                            onChange={(val) => handleColumnSettingChange('background', val)}
                        />
                    </GroupHeader>

                    <GroupHeader title="Spacing">
                        <ResponsiveBoxControl
                            label="Padding"
                            values={column?.settings?.padding || {}}
                            onChange={(val) => handleColumnSettingChange('padding', val)}
                        />
                        <ResponsiveBoxControl
                            label="Margin"
                            values={column?.settings?.margin || {}}
                            onChange={(val) => handleColumnSettingChange('margin', val)}
                        />
                    </GroupHeader>

                    <GroupHeader title="Border">
                        <BorderControl
                            settings={column?.settings || {}}
                            onChange={handleColumnSettingChange}
                        />
                        <ResponsiveBoxControl
                            label="Border Width"
                            values={column?.settings?.borderWidth || {}}
                            onChange={(val) => handleColumnSettingChange('borderWidth', val)}
                        />
                        <ResponsiveBoxControl
                            label="Border Radius"
                            values={column?.settings?.borderRadius || {}}
                            onChange={(val) => handleColumnSettingChange('borderRadius', val)}
                        />
                    </GroupHeader>

                    <AnimationControl
                        settings={settings}
                        onChange={handleColumnSettingChange}
                        scopeLabel="column"
                    />

                    <DeveloperToolsControl
                        settings={settings}
                        onChange={handleColumnSettingChange}
                        scopeLabel="column"
                    />
                </div>
            )}
        </SettingsShell>
    );
}
