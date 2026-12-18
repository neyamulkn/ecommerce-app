import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';
import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import RangeControl from '@backend/builder/settings/controls/RangeControl';

const value = (settings, key, fallback) => settings?.[key] ?? fallback;
const inputClass = 'w-full rounded border border-gray-200 px-3 py-2 text-sm';

export default function BusinessShowcaseClientsStyle({ settings, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop';
    const DeviceIcon = activeDevice === 'mobile' ? MonitorSmartphone : (activeDevice === 'tablet' ? TabletSmartphoneIcon : Monitor);
    const legacyColumns = {
        desktop: value(settings, 'columnsDesktop', value(settings, 'columns', 5)),
        tablet: value(settings, 'columnsTablet', 3),
        mobile: value(settings, 'columnsMobile', 2),
    };
    const columnsByDevice = settings?.columnsByDevice || legacyColumns;
    const displayMode = settings?.displayMode === 'grid' ? 'grid' : 'slider';
    const defaultCardGaps = { desktop: 20, tablet: 16, mobile: 10 };
    const cardGapByDevice = settings?.cardGapByDevice || defaultCardGaps;
    const sectionPaddingByDevice = settings?.sectionPaddingByDevice || {};
    const defaultSectionSpace = activeDevice === 'mobile' ? 40 : (activeDevice === 'tablet' ? 48 : 56);
    const sectionSpace = sectionPaddingByDevice[activeDevice] || {};
    const columnLimits = activeDevice === 'desktop' ? { min: 2, max: 6 } : (activeDevice === 'tablet' ? { min: 2, max: 4 } : { min: 1, max: 2 });

    return (
        <>
            <GroupHeader title="Section Layout">
                <Field label="Display mode">
                    <select className={inputClass} value={displayMode} onChange={(event) => onChange('displayMode', event.target.value)}>
                        <option value="slider">Slider</option>
                        <option value="grid">Grid</option>
                    </select>
                </Field>
                <Field label={<span className="flex items-center gap-1">{displayMode === 'slider' ? 'Visible Boxes' : 'Columns'} <DeviceIcon className="h-3.5 w-3.5 text-blue-400" /></span>}>
                    <input type="number" min={columnLimits.min} max={columnLimits.max} className={inputClass} value={Number(columnsByDevice[activeDevice] ?? legacyColumns[activeDevice])} onChange={(event) => onChange('columnsByDevice', { ...columnsByDevice, [activeDevice]: Number(event.target.value) })} />
                    <small className="mt-1 block text-[11px] leading-4 text-gray-400">Uses the device selected in the builder toolbar.</small>
                </Field>
                <RangeControl label={`Card Gap (${activeDevice})`} value={Number(cardGapByDevice[activeDevice] ?? defaultCardGaps[activeDevice])} min={0} max={48} suffix="px" onChange={(nextValue) => onChange('cardGapByDevice', { ...cardGapByDevice, [activeDevice]: nextValue })} />
                {displayMode === 'slider' ? <>
                    <Toggle label="Show slider arrows" checked={settings?.showSliderArrows !== false} onChange={(checked) => onChange('showSliderArrows', checked)} />
                    {settings?.showSliderArrows !== false ? <Field label="Arrow position">
                        <select className={inputClass} value={settings?.sliderArrowPosition === 'below' ? 'below' : 'sides'} onChange={(event) => onChange('sliderArrowPosition', event.target.value)}>
                            <option value="sides">Left & right sides</option>
                            <option value="below">Below cards</option>
                        </select>
                    </Field> : null}
                </> : null}
                <Field label="Heading alignment">
                    <select className={inputClass} value={value(settings, 'headingAlignment', 'center')} onChange={(event) => onChange('headingAlignment', event.target.value)}>
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                    </select>
                </Field>
            </GroupHeader>
            <GroupHeader title="Card Content">
                <Field label="Display style">
                    <select className={inputClass} value={value(settings, 'displayStyle', 'logo-wall')} onChange={(event) => onChange('displayStyle', event.target.value)}>
                        <option value="logo-wall">Compact logo wall (recommended)</option>
                        <option value="cards">Detailed cards</option>
                    </select>
                </Field>
                <Field label="Logo display size">
                    <select className={inputClass} value={value(settings, 'logoSize', 'medium')} onChange={(event) => onChange('logoSize', event.target.value)}>
                        <option value="small">Small</option>
                        <option value="medium">Medium</option>
                        <option value="large">Large</option>
                    </select>
                </Field>
                <Toggle label="Show client / partner name" checked={value(settings, 'showName', true) !== false} onChange={(checked) => onChange('showName', checked)} />
                <Toggle label="Show description" checked={value(settings, 'showDescription', false) === true} onChange={(checked) => onChange('showDescription', checked)} />
            </GroupHeader>
            <GroupHeader title={`Section Spacing (${activeDevice})`}>
                <RangeControl
                    label="Top Space"
                    value={Number(sectionSpace.top ?? defaultSectionSpace)}
                    min={0}
                    max={140}
                    suffix="px"
                    onChange={(nextValue) => onChange('sectionPaddingByDevice', {
                        ...sectionPaddingByDevice,
                        [activeDevice]: { ...sectionSpace, top: nextValue },
                    })}
                />
                <RangeControl
                    label="Bottom Space"
                    value={Number(sectionSpace.bottom ?? defaultSectionSpace)}
                    min={0}
                    max={140}
                    suffix="px"
                    onChange={(nextValue) => onChange('sectionPaddingByDevice', {
                        ...sectionPaddingByDevice,
                        [activeDevice]: { ...sectionSpace, bottom: nextValue },
                    })}
                />
            </GroupHeader>
        </>
    );
}

function Field({ label, children }) {
    return <label className="mb-3 block"><span className="mb-1 block text-xs font-semibold text-gray-600">{label}</span>{children}</label>;
}

function Toggle({ label, checked, onChange }) {
    return <label className="mb-2 flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}</label>;
}
