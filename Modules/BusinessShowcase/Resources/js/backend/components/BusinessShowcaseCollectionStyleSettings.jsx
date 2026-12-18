import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import RangeControl from '@backend/builder/settings/controls/RangeControl';
import { useBuilderDevice } from '@backend/contexts/BuilderContext';

const inputClass = 'w-full rounded border border-gray-200 px-3 py-2 text-sm';

export default function BusinessShowcaseCollectionStyleSettings({ settings, onChange, defaults, displayOptions = [], titleDefaults = null, displayModeControl = false, maxColumnsByDevice = {} }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop';
    const DeviceIcon = activeDevice === 'mobile' ? MonitorSmartphone : (activeDevice === 'tablet' ? TabletSmartphoneIcon : Monitor);
    const columns = settings?.columnsByDevice || defaults;
    const sectionPaddingByDevice = settings?.sectionPaddingByDevice || {};
    const defaultSectionSpace = activeDevice === 'mobile' ? 44 : (activeDevice === 'tablet' ? 52 : 56);
    const sectionSpace = sectionPaddingByDevice[activeDevice] || {};
    const limits = activeDevice === 'desktop' ? { min: 2, max: maxColumnsByDevice.desktop || 6 } : (activeDevice === 'tablet' ? { min: 1, max: maxColumnsByDevice.tablet || 4 } : { min: 1, max: maxColumnsByDevice.mobile || 2 });
    const cardTitleSizeByDevice = settings?.cardTitleSizeByDevice || titleDefaults || {};
    const defaultCardGaps = { desktop: 20, tablet: 16, mobile: 10 };
    const cardGapByDevice = settings?.cardGapByDevice || defaultCardGaps;

    return (
        <>
            <GroupHeader title="Section Layout">
                {displayModeControl ? <label className="mb-3 block">
                    <span className="mb-1 block text-xs font-semibold text-gray-600">Display mode</span>
                    <select className={inputClass} value={settings?.displayMode === 'grid' ? 'grid' : 'slider'} onChange={(event) => onChange('displayMode', event.target.value)}>
                        <option value="slider">Slider</option>
                        <option value="grid">Grid</option>
                    </select>
                </label> : null}
                <label className="mb-3 block">
                    <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-gray-600">{displayModeControl && settings?.displayMode !== 'grid' ? 'Visible Boxes' : 'Columns'} <DeviceIcon className="h-3.5 w-3.5 text-blue-400" /></span>
                    <input type="number" min={limits.min} max={limits.max} className={inputClass} value={Number(columns[activeDevice] ?? defaults[activeDevice])} onChange={(event) => onChange('columnsByDevice', { ...columns, [activeDevice]: Number(event.target.value) })} />
                    <small className="mt-1 block text-[11px] leading-4 text-gray-400">Uses the device selected in the builder toolbar.</small>
                </label>
                <RangeControl
                    label={`Card Gap (${activeDevice})`}
                    value={Number(cardGapByDevice[activeDevice] ?? defaultCardGaps[activeDevice])}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(value) => onChange('cardGapByDevice', {
                        ...cardGapByDevice,
                        [activeDevice]: value,
                    })}
                />
                {displayModeControl && settings?.displayMode !== 'grid' ? <>
                    <label className="mb-3 flex items-center gap-2 text-sm text-gray-700">
                        <input type="checkbox" checked={settings?.showSliderArrows !== false} onChange={(event) => onChange('showSliderArrows', event.target.checked)} />
                        Show slider arrows
                    </label>
                    {settings?.showSliderArrows !== false ? <label className="mb-3 block">
                        <span className="mb-1 block text-xs font-semibold text-gray-600">Arrow position</span>
                        <select className={inputClass} value={settings?.sliderArrowPosition === 'below' ? 'below' : 'sides'} onChange={(event) => onChange('sliderArrowPosition', event.target.value)}>
                            <option value="sides">Left & right sides</option>
                            <option value="below">Below cards</option>
                        </select>
                    </label> : null}
                </> : null}
                <label className="mb-3 block">
                    <span className="mb-1 block text-xs font-semibold text-gray-600">Heading alignment</span>
                    <select className={inputClass} value={settings?.headingAlignment || 'center'} onChange={(event) => onChange('headingAlignment', event.target.value)}>
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                    </select>
                </label>
            </GroupHeader>

            {titleDefaults ? <GroupHeader title={`Card Title (${activeDevice})`}>
                <RangeControl
                    label="Title Size"
                    value={Number(cardTitleSizeByDevice[activeDevice] ?? titleDefaults[activeDevice])}
                    min={12}
                    max={28}
                    suffix="px"
                    onChange={(value) => onChange('cardTitleSizeByDevice', {
                        ...cardTitleSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
                <label className="mb-3 block">
                    <span className="mb-1 block text-xs font-semibold text-gray-600">Font weight</span>
                    <select className={inputClass} value={Number(settings?.cardTitleWeight || 400)} onChange={(event) => onChange('cardTitleWeight', Number(event.target.value))}>
                        <option value={400}>Normal</option>
                        <option value={500}>Medium</option>
                        <option value={600}>Semi Bold</option>
                        <option value={700}>Bold</option>
                    </select>
                </label>
            </GroupHeader> : null}

            <GroupHeader title={`Section Spacing (${activeDevice})`}>
                <RangeControl
                    label="Top Space"
                    value={Number(sectionSpace.top ?? defaultSectionSpace)}
                    min={0}
                    max={140}
                    suffix="px"
                    onChange={(value) => onChange('sectionPaddingByDevice', {
                        ...sectionPaddingByDevice,
                        [activeDevice]: { ...sectionSpace, top: value },
                    })}
                />
                <RangeControl
                    label="Bottom Space"
                    value={Number(sectionSpace.bottom ?? defaultSectionSpace)}
                    min={0}
                    max={140}
                    suffix="px"
                    onChange={(value) => onChange('sectionPaddingByDevice', {
                        ...sectionPaddingByDevice,
                        [activeDevice]: { ...sectionSpace, bottom: value },
                    })}
                />
            </GroupHeader>

            {displayOptions.length ? <GroupHeader title="Card Content">
                {displayOptions.map((option) => <label className="mb-2 flex items-center gap-2 text-sm text-gray-700" key={option.key}><input type="checkbox" checked={(settings?.[option.key] ?? option.defaultValue) !== false} onChange={(event) => onChange(option.key, event.target.checked)} />{option.label}</label>)}
            </GroupHeader> : null}
        </>
    );
}
