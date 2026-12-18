import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent } from '../utils/contentVisibility';

const getValue = (settings, key, fallback) => settings?.[key] ?? fallback;

export default function AccordionStyle({ settings = {}, content = {}, onChange }) {
    return (
        <>
            <GroupHeader title="FAQ Behavior">
                <ToggleControl
                    label="Open first question"
                    checked={getValue(settings, 'openFirst', true) !== false}
                    onChange={(checked) => onChange('openFirst', checked)}
                />
                <ToggleControl
                    label="Allow multiple questions open"
                    checked={Boolean(getValue(settings, 'allowMultiple', false))}
                    onChange={(checked) => onChange('allowMultiple', checked)}
                />
                <ToggleControl
                    label="Show question search"
                    checked={Boolean(getValue(settings, 'showSearch', false))}
                    onChange={(checked) => onChange('showSearch', checked)}
                />
            </GroupHeader>

            <GroupHeader title="FAQ Layout">
                <RangeControl
                    label="Content Width"
                    value={Number(getValue(settings, 'maxWidth', 900))}
                    min={280}
                    max={1400}
                    step={10}
                    suffix="px"
                    onChange={(next) => onChange('maxWidth', next)}
                />
                <RangeControl
                    label="Section Padding"
                    value={Number(getValue(settings, 'paddingY', 32))}
                    min={0}
                    max={160}
                    suffix="px"
                    onChange={(next) => onChange('paddingY', next)}
                />
                <RangeControl
                    label="Question Gap"
                    value={Number(getValue(settings, 'itemGap', 12))}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(next) => onChange('itemGap', next)}
                />
                <RangeControl
                    label="Corner Radius"
                    value={Number(getValue(settings, 'radius', 16))}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(next) => onChange('radius', next)}
                />
                <SelectControl
                    label="Heading Alignment"
                    value={getValue(settings, 'headingAlign', 'center')}
                    onChange={(next) => onChange('headingAlign', next)}
                    options={[
                        { value: 'left', label: 'Left' },
                        { value: 'center', label: 'Center' },
                        { value: 'right', label: 'Right' },
                    ]}
                />
            </GroupHeader>

            <GroupHeader title="Heading Typography" visible={hasContent([content.eyebrow, content.title, content.subtitle])}>
                <RangeControl
                    label="Heading Size"
                    value={Number(getValue(settings, 'headingSize', 40))}
                    min={20}
                    max={72}
                    suffix="px"
                    onChange={(next) => onChange('headingSize', next)}
                />
                <ColorControl
                    label="Section Label"
                    value={getValue(settings, 'eyebrowColor', '#2563eb')}
                    defaultColor="#2563eb"
                    onChange={(next) => onChange('eyebrowColor', next || '#2563eb')}
                />
                <ColorControl
                    label="Heading"
                    value={getValue(settings, 'headingColor', '#0f172a')}
                    defaultColor="#0f172a"
                    onChange={(next) => onChange('headingColor', next || '#0f172a')}
                />
                <ColorControl
                    label="Description"
                    value={getValue(settings, 'subtitleColor', '#64748b')}
                    defaultColor="#64748b"
                    onChange={(next) => onChange('subtitleColor', next || '#64748b')}
                />
            </GroupHeader>

            <GroupHeader title="Question Cards" visible={content.sourceMode === 'saved' || hasContent(content.items)}>
                <RangeControl
                    label="Question Size"
                    value={Number(getValue(settings, 'titleSize', 16))}
                    min={12}
                    max={32}
                    suffix="px"
                    onChange={(next) => onChange('titleSize', next)}
                />
                <RangeControl
                    label="Answer Size"
                    value={Number(getValue(settings, 'contentSize', 15))}
                    min={11}
                    max={24}
                    suffix="px"
                    onChange={(next) => onChange('contentSize', next)}
                />
                <ColorControl
                    label="Card Background"
                    value={getValue(settings, 'headerBg', '#ffffff')}
                    defaultColor="#ffffff"
                    onChange={(next) => onChange('headerBg', next || '#ffffff')}
                />
                <ColorControl
                    label="Open Background"
                    value={getValue(settings, 'openBackground', '#ffffff')}
                    defaultColor="#ffffff"
                    onChange={(next) => onChange('openBackground', next || '#ffffff')}
                />
                <ColorControl
                    label="Question"
                    value={getValue(settings, 'questionColor', '#0f172a')}
                    defaultColor="#0f172a"
                    onChange={(next) => onChange('questionColor', next || '#0f172a')}
                />
                <ColorControl
                    label="Open Question"
                    value={getValue(settings, 'activeQuestionColor', '#2563eb')}
                    defaultColor="#2563eb"
                    onChange={(next) => onChange('activeQuestionColor', next || '#2563eb')}
                />
                <ColorControl
                    label="Answer"
                    value={getValue(settings, 'contentColor', '#64748b')}
                    defaultColor="#64748b"
                    onChange={(next) => onChange('contentColor', next || '#64748b')}
                />
                <ColorControl
                    label="Border"
                    value={getValue(settings, 'borderColor', '#e2e8f0')}
                    defaultColor="#e2e8f0"
                    onChange={(next) => onChange('borderColor', next || '#e2e8f0')}
                />
                <ColorControl
                    label="Open Border"
                    value={getValue(settings, 'activeBorderColor', '#93c5fd')}
                    defaultColor="#93c5fd"
                    onChange={(next) => onChange('activeBorderColor', next || '#93c5fd')}
                />
                <ToggleControl
                    label="Show border"
                    checked={getValue(settings, 'showBorder', true) !== false}
                    onChange={(checked) => onChange('showBorder', checked)}
                />
                <ToggleControl
                    label="Show soft shadow"
                    checked={getValue(settings, 'showShadow', true) !== false}
                    onChange={(checked) => onChange('showShadow', checked)}
                />
            </GroupHeader>

            <GroupHeader title="Open & Close Icon" visible={content.sourceMode === 'saved' || hasContent(content.items)}>
                <SelectControl
                    label="Icon"
                    value={getValue(settings, 'iconType', 'plus')}
                    onChange={(next) => onChange('iconType', next)}
                    options={[
                        { value: 'plus', label: 'Plus / Minus' },
                        { value: 'chevron', label: 'Chevron' },
                    ]}
                />
                <SelectControl
                    label="Position"
                    value={getValue(settings, 'iconPosition', 'right')}
                    onChange={(next) => onChange('iconPosition', next)}
                    options={[
                        { value: 'right', label: 'Right' },
                        { value: 'left', label: 'Left' },
                    ]}
                />
                <ColorControl
                    label="Icon"
                    value={getValue(settings, 'iconColor', '#2563eb')}
                    defaultColor="#2563eb"
                    onChange={(next) => onChange('iconColor', next || '#2563eb')}
                />
                <ColorControl
                    label="Icon Background"
                    value={getValue(settings, 'iconBackground', '#eff6ff')}
                    defaultColor="#eff6ff"
                    onChange={(next) => onChange('iconBackground', next || '#eff6ff')}
                />
                <ColorControl
                    label="Open Icon"
                    value={getValue(settings, 'activeIconColor', '#ffffff')}
                    defaultColor="#ffffff"
                    onChange={(next) => onChange('activeIconColor', next || '#ffffff')}
                />
                <ColorControl
                    label="Open Icon Background"
                    value={getValue(settings, 'activeIconBackground', '#2563eb')}
                    defaultColor="#2563eb"
                    onChange={(next) => onChange('activeIconBackground', next || '#2563eb')}
                />
                <RangeControl
                    label="Open / Close Speed"
                    value={Number(getValue(settings, 'transitionDuration', 300))}
                    min={100}
                    max={800}
                    step={25}
                    suffix="ms"
                    onChange={(next) => onChange('transitionDuration', next)}
                />
            </GroupHeader>

            <GroupHeader title="Help Box" visible={hasContent([content.helpTitle, content.helpDescription, content.helpButtonText])}>
                <ColorControl
                    label="Background"
                    value={getValue(settings, 'helpBackground', '#0f2f57')}
                    defaultColor="#0f2f57"
                    onChange={(next) => onChange('helpBackground', next || '#0f2f57')}
                />
                <ColorControl
                    label="Button Background"
                    value={getValue(settings, 'helpButtonBackground', '#2563eb')}
                    defaultColor="#2563eb"
                    onChange={(next) => onChange('helpButtonBackground', next || '#2563eb')}
                />
                <ColorControl
                    label="Button Text"
                    value={getValue(settings, 'helpButtonColor', '#ffffff')}
                    defaultColor="#ffffff"
                    onChange={(next) => onChange('helpButtonColor', next || '#ffffff')}
                />
            </GroupHeader>
        </>
    );
}
