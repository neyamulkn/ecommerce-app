import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

export default function OffersStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const device = deviceType || 'desktop';
    const values = settings.offers || {};
    const update = (name, value) => onChange('offers', { ...values, [name]: value });
    const autoplay = values.autoplay ?? content.autoplay ?? false;
    return <>
        <GroupHeader title="Slider">
            <ToggleControl label="Auto play" checked={autoplay} onChange={(value) => update('autoplay', value)} />
            {autoplay ? <RangeControl label="Slide interval" value={Number(values.autoplayDelay ?? content.autoplayDelay ?? 2500)} min={1000} max={20000} step={100} suffix="ms" onChange={(value) => update('autoplayDelay', value)} /> : null}
            <ToggleControl label="Show arrow buttons" checked={values.showNavigation ?? content.showNavigation ?? true} onChange={(value) => update('showNavigation', value)} />
            <ToggleControl label="Return to first offer" checked={values.rewind ?? content.rewind ?? true} onChange={(value) => update('rewind', value)} />
        </GroupHeader>
        <GroupHeader title="Layout">
            <RangeControl label={<DeviceLabel>Visible offers</DeviceLabel>} value={values.columns?.[device] ?? (device === 'desktop' ? 4 : device === 'tablet' ? 2 : 1)} min={1} max={6} step={1} onChange={(value) => update('columns', { ...values.columns, [device]: value })} />
            <SelectControl label="Card shape" value={values.cardShape || 'portrait'} options={[['portrait', 'Portrait'], ['square', 'Square'], ['landscape', 'Landscape']].map(([value, label]) => ({ value, label }))} onChange={(value) => update('cardShape', value)} />
            <RangeControl label={<DeviceLabel>Card height (0 = automatic)</DeviceLabel>} value={Number(getResponsiveValue(values.cardHeight, device, 0))} min={0} max={800} suffix="px" onChange={(value) => update('cardHeight', { ...toResponsiveObject(values.cardHeight), [device]: value })} />
            {[
                ['gap', 'Card gap', 15, 0, 80],
                ['cardRadius', 'Corner radius', 15, 0, 60],
                ['cardPadding', 'Details padding', 30, 12, 60],
            ].map(([name, label, fallback, min, max]) => <RangeControl key={name} label={label} value={values[name] ?? fallback} min={min} max={max} suffix="px" onChange={(value) => update(name, value)} />)}
        </GroupHeader>
        <GroupHeader title="Typography" visible={hasContent(content.title) || (Array.isArray(content.items) ? content.items : []).some((item) => item.contentType !== 'image' && hasContent([item.title, item.description]))} defaultOpen={false}>
            <SelectControl label="Title alignment" value={values.titleAlign || 'center'} options={['left', 'center', 'right'].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} onChange={(value) => update('titleAlign', value)} />
            {[
                ['titleSize', 'Title size', 50, 20, 80], ['titleGap', 'Title spacing', 50, 0, 120],
                ['cardTitleSize', 'Offer title size', 28, 16, 48], ['textSize', 'Description size', 16, 12, 28],
            ].map(([name, label, fallback, min, max]) => <RangeControl key={name} label={label} value={values[name] ?? fallback} min={min} max={max} suffix="px" onChange={(value) => update(name, value)} />)}
        </GroupHeader>
        <GroupHeader title="Colors" defaultOpen={false}>
            {[
                ['titleColor', 'Title', '#111111'], ['cardColor', 'Details background', '#0067ee'], ['textColor', 'Details text', '#ffffff'],
                ['buttonColor', 'Button background', '#ffffff'], ['buttonTextColor', 'Button text', '#111111'],
            ].map(([name, label, fallback]) => <ColorControl key={name} label={label} value={values[name] || fallback} onChange={(value) => update(name, value)} />)}
        </GroupHeader>
    </>;
}
