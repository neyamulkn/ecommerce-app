import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

export default function NewsletterStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const design = settings.newsletter || {};
    const update = (key, value) => onChange('newsletter', { ...design, [key]: value });
    const range = (key, label, fallback, min, max) => <RangeControl label={<DeviceLabel>{label}</DeviceLabel>} value={design[key]?.[deviceType] ?? design[key]?.desktop ?? fallback} min={min} max={max} suffix="px" onChange={(value) => update(key, { ...design[key], [deviceType]: value })} />;
    return <>
        <GroupHeader title="Layout">
            <SelectControl label="Form layout" value={design.layout || 'inline'} options={[{ value: 'inline', label: 'Inline' }, { value: 'stacked', label: 'Stacked' }]} onChange={(value) => update('layout', value)} />
            {!content.showName && design.layout !== 'stacked' ? <SelectControl label="Form style" value={design.formStyle || 'separate'} options={[{ value: 'separate', label: 'Separate field & button' }, { value: 'joined', label: 'Button inside field' }]} onChange={(value) => update('formStyle', value)} /> : null}
            {range('maxWidth', 'Form width', 760, 240, 1400)}
            <RangeControl label="Field & button gap" value={design.gap ?? 12} min={0} max={40} suffix="px" onChange={(value) => update('gap', value)} />
        </GroupHeader>
        {content.title || content.description || content.note || content.emailLabel || (content.showName && content.nameLabel) ? <GroupHeader title="Text">
            <SelectControl label="Alignment" value={design.alignment || 'left'} options={['left','center','right'].map((value) => ({ value, label: value }))} onChange={(value) => update('alignment', value)} />
            {content.title ? <>{range('titleSize', 'Heading size', 32, 18, 64)}<ColorControl label="Heading" value={design.titleColor || ''} onChange={(value) => update('titleColor', value)} /></> : null}
            <ColorControl label="Description & labels" value={design.textColor || ''} onChange={(value) => update('textColor', value)} />
        </GroupHeader> : null}
        <GroupHeader title="Fields">
            {range('inputHeight', 'Height', 52, 36, 80)}
            {design.formStyle === 'joined' ? range('joinedPadding', 'Joined form padding', 10, 0, 30) : null}
            {range('textSize', 'Text size', 16, 12, 24)}
            <RangeControl label="Corner radius" value={design.inputRadius ?? 10} min={0} max={100} suffix="px" onChange={(value) => update('inputRadius', value)} />
            {[['inputBgColor','Background'],['inputTextColor','Text'],['inputBorderColor','Border']].map(([key,label]) => <ColorControl key={key} label={label} value={design[key] || ''} onChange={(value) => update(key,value)} />)}
        </GroupHeader>
        <GroupHeader title="Button">
            {range('buttonSize', 'Button height', 40, 24, 80)}
            {content.note ? range('noteSize', 'Note text size', 14, 10, 24) : null}
            <ColorControl label="Hover background" value={design.buttonHoverBgColor || design.buttonBgColor || '#2563eb'} onChange={(value) => update('buttonHoverBgColor', value)} />
            <RangeControl label="Corner radius" value={design.buttonRadius ?? 10} min={0} max={100} suffix="px" onChange={(value) => update('buttonRadius', value)} />
            <ColorControl label="Background" value={design.buttonBgColor || ''} onChange={(value) => update('buttonBgColor', value)} />
            <ColorControl label="Text & icon" value={design.buttonTextColor || ''} onChange={(value) => update('buttonTextColor', value)} />
        </GroupHeader>
    </>;
}
