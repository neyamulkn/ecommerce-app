import ColorControl from '@backend/builder/settings/controls/ColorControl';
import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import RangeControl from '@backend/builder/settings/controls/RangeControl';
import { useBuilderDevice } from '@backend/contexts/BuilderContext';

export default function Features({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = ['desktop', 'tablet', 'mobile'].includes(deviceType)
        ? deviceType
        : 'desktop';
    const features = settings?.themeFeatures || {};
    const columns = {
        desktop: Number(features?.columns?.desktop ?? 3),
        tablet: Number(features?.columns?.tablet ?? 2),
        mobile: Number(features?.columns?.mobile ?? 1),
    };

    const update = (key, value) => {
        onChange('themeFeatures', {
            ...features,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Feature Layout">
                <RangeControl
                    label="Content Width"
                    value={Number(features?.contentWidth ?? 1152)}
                    min={480}
                    max={1440}
                    step={10}
                    suffix="px"
                    onChange={(value) => update('contentWidth', value)}
                />
                <RangeControl
                    label={`Columns (${activeDevice})`}
                    value={columns[activeDevice]}
                    min={1}
                    max={4}
                    onChange={(value) => update('columns', {
                        ...columns,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label="Card Gap"
                    value={Number(features?.gap ?? 24)}
                    min={0}
                    max={80}
                    suffix="px"
                    onChange={(value) => update('gap', value)}
                />
                <RangeControl
                    label="Card Radius"
                    value={Number(features?.cardRadius ?? 20)}
                    min={0}
                    max={50}
                    suffix="px"
                    onChange={(value) => update('cardRadius', value)}
                />
            </GroupHeader>

            <GroupHeader title="Feature Colors">
                <div className="space-y-3">
                    <ColorControl label="Eyebrow" value={features?.eyebrowColor || '#4F46E5'} onChange={(value) => update('eyebrowColor', value)} />
                    <ColorControl label="Section Title" value={features?.titleColor || '#0B1220'} onChange={(value) => update('titleColor', value)} />
                    <ColorControl label="Section Description" value={features?.descriptionColor || '#5B6478'} onChange={(value) => update('descriptionColor', value)} />
                    <ColorControl label="Card Background" value={features?.cardBackground || '#FFFFFF'} onChange={(value) => update('cardBackground', value)} />
                    <ColorControl label="Card Border" value={features?.cardBorder || '#EEF0F6'} onChange={(value) => update('cardBorder', value)} />
                    <ColorControl label="Card Title" value={features?.cardTitle || '#0B1220'} onChange={(value) => update('cardTitle', value)} />
                    <ColorControl label="Card Text" value={features?.cardText || '#5B6478'} onChange={(value) => update('cardText', value)} />
                    <ColorControl label="Icon" value={features?.iconColor || '#4F46E5'} onChange={(value) => update('iconColor', value)} />
                    <ColorControl label="Icon Background" value={features?.iconBackground || '#EEF2FF'} onChange={(value) => update('iconBackground', value)} />
                </div>
            </GroupHeader>
        </>
    );
}
