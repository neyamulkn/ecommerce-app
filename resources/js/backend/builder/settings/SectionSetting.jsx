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
import {
    DEFAULT_SECTION_CONTENT_WIDTH,
    SECTION_CONTENT_WIDTH_PRESET,
    SECTION_WIDTH_MODE,
    resolveSectionContentWidthPreset,
    resolveSectionWidthMode,
} from '../canvas/utils/sectionSurface';

const tabs = [
    { id: 'layout', label: 'Layout' },
    { id: 'style', label: 'Style' },
];

export default function SectionSetting({
    section,
    darkMode = false,
    onClose,
    actions = {},
}) {
    const [activeTab, setActiveTab] = useState('layout');
    const { deviceType } = useBuilderDevice();
    const {
        handleSectionColumnWidthChange,
        handleSectionLayoutChange,
        handleSectionSettingChange,
    } = actions;

    const updateResponsiveLayout = (key, nextValue) => {
        const current = toResponsiveObject(section.layout?.[key]);
        handleSectionLayoutChange(key, { ...current, [deviceType]: nextValue });
    };

    const sectionGap = Number(getResponsiveValue(section.layout?.gap, deviceType, 15)) || 0;
    const safeGap = Math.max(0, Math.min(sectionGap, 100));
    const sectionWidthMode = resolveSectionWidthMode(section.layout);
    const contentWidthPreset = resolveSectionContentWidthPreset(section.layout);
    const isBoxed = sectionWidthMode === SECTION_WIDTH_MODE.BOXED;

    const handleSectionWidthModeChange = (nextMode) => {
        handleSectionLayoutChange('widthMode', nextMode);

        if (
            nextMode === SECTION_WIDTH_MODE.BOXED
            && contentWidthPreset === SECTION_CONTENT_WIDTH_PRESET.FULL
        ) {
            handleSectionLayoutChange(
                'contentWidthPreset',
                SECTION_CONTENT_WIDTH_PRESET.DEFAULT
            );
        }
    };

    return (
        <SettingsShell
            title="Edit Section"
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
                    <GroupHeader title="Container">
                        <DeviceLabel>Section Width</DeviceLabel>
                        <div className="mb-2 grid grid-cols-2 gap-1 rounded-md border border-gray-200 bg-gray-50 p-1">
                            {[
                                { value: SECTION_WIDTH_MODE.FULL, label: 'Full Width' },
                                { value: SECTION_WIDTH_MODE.BOXED, label: 'Boxed' },
                            ].map((option) => {
                                const isActive = sectionWidthMode === option.value;

                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => handleSectionWidthModeChange(option.value)}
                                        className={`rounded px-2 py-1.5 text-xs font-medium transition ${
                                            isActive
                                                ? 'bg-white text-blue-600 shadow-sm ring-1 ring-blue-200'
                                                : 'text-gray-500 hover:text-gray-700'
                                        }`}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>
                        <p className="mb-3 text-[10px] leading-4 text-gray-400">
                            {isBoxed
                                ? 'Background and content stay together inside the box.'
                                : 'Background spans the section while content uses its own width.'}
                        </p>

                        <DeviceLabel>{isBoxed ? 'Box Width' : 'Content Width'}</DeviceLabel>
                        <div className={`mb-3 grid gap-1 rounded-md border border-gray-200 bg-gray-50 p-1 ${
                            isBoxed ? 'grid-cols-2' : 'grid-cols-3'
                        }`}>
                            {[
                                {
                                    value: SECTION_CONTENT_WIDTH_PRESET.DEFAULT,
                                    label: `Default (${DEFAULT_SECTION_CONTENT_WIDTH}px)`,
                                },
                                ...(!isBoxed ? [{
                                    value: SECTION_CONTENT_WIDTH_PRESET.FULL,
                                    label: 'Full Width',
                                }] : []),
                                { value: SECTION_CONTENT_WIDTH_PRESET.CUSTOM, label: 'Custom' },
                            ].map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    title={option.label}
                                    onClick={() => handleSectionLayoutChange('contentWidthPreset', option.value)}
                                    className={`rounded px-1.5 py-1.5 text-[10px] font-medium leading-4 transition ${
                                        contentWidthPreset === option.value
                                            ? 'bg-white text-blue-600 shadow-sm ring-1 ring-blue-200'
                                            : 'text-gray-500 hover:text-gray-700'
                                    }`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>

                        {contentWidthPreset === SECTION_CONTENT_WIDTH_PRESET.CUSTOM && (
                            <SizeUnitControl
                                label={isBoxed ? 'Custom Box Width' : 'Custom Content Width'}
                                value={getResponsiveValue(section.layout?.width, deviceType, `${DEFAULT_SECTION_CONTENT_WIDTH}px`)}
                                onChange={(value) => updateResponsiveLayout('width', value)}
                                className="mb-3"
                            />
                        )}

                        <RangeControl
                            label={<DeviceLabel>Column Gap</DeviceLabel>}
                            value={safeGap}
                            min={0}
                            max={100}
                            suffix="px"
                            onChange={(value) => updateResponsiveLayout('gap', value)}
                        />

                        <DeviceLabel>{isBoxed ? 'Box Align' : 'Content Align'}</DeviceLabel>
                        <select
                            value={getResponsiveValue(section.layout?.align, deviceType, 'center')}
                            onChange={(event) => updateResponsiveLayout('align', event.target.value)}
                            className="mb-2 w-full rounded border p-2 text-xs text-gray-600"
                        >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                        </select>
                    </GroupHeader>

                    <GroupHeader title="Columns">
                        <p className="mb-3 text-[10px] leading-4 text-gray-400">
                            Add or remove columns on the canvas, then adjust their width for each device below.
                        </p>

                        <DeviceLabel className="mb-2">Responsive Widths</DeviceLabel>
                        {(section.columns || []).map((column, index) => (
                            <SizeUnitControl
                                key={column.id || index}
                                label={`Column ${index + 1}`}
                                value={getResponsiveValue(column?.width, deviceType, '100%')}
                                onChange={(value) => handleSectionColumnWidthChange?.(column.id, value)}
                                className="mb-3 rounded border border-gray-200 p-2"
                                showDevice={false}
                            />
                        ))}
                    </GroupHeader>
                </div>
            )}

            {activeTab === 'style' && (
                <div className="space-y-2">
                    <GroupHeader title="Section Background">
                        <BackgroundControl
                            value={typeof section.settings?.background === 'string'
                                ? { type: 'color', color: section.settings?.background }
                                : (section.settings?.background || {})}
                            onChange={(val) => handleSectionSettingChange('background', val)}
                        />
                    </GroupHeader>

                    <GroupHeader title="Spacing">
                        <ResponsiveBoxControl
                            label="Padding"
                            values={section.settings?.padding || {}}
                            onChange={(val) => handleSectionSettingChange('padding', val)}
                        />
                        <ResponsiveBoxControl
                            label="Margin"
                            values={section.settings?.margin || {}}
                            onChange={(val) => handleSectionSettingChange('margin', val)}
                        />
                    </GroupHeader>

                    <GroupHeader title="Border">
                        <BorderControl settings={section.settings || {}} onChange={handleSectionSettingChange} />
                        <ResponsiveBoxControl
                            label="Border Width"
                            values={section.settings?.borderWidth || {}}
                            onChange={(val) => handleSectionSettingChange('borderWidth', val)}
                        />
                        <ResponsiveBoxControl
                            label="Border Radius"
                            values={section.settings?.borderRadius || {}}
                            onChange={(val) => handleSectionSettingChange('borderRadius', val)}
                        />
                    </GroupHeader>

                    <AnimationControl
                        settings={section.settings || {}}
                        onChange={handleSectionSettingChange}
                        scopeLabel="section"
                    />

                    <DeveloperToolsControl
                        settings={section.settings || {}}
                        onChange={handleSectionSettingChange}
                        scopeLabel="section"
                    />
                </div>
            )}
        </SettingsShell>
    );
}
