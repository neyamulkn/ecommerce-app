import ColorControl from '@backend/builder/settings/controls/ColorControl';
import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import RangeControl from '@backend/builder/settings/controls/RangeControl';
import { useBuilderDevice } from '@backend/contexts/BuilderContext';

export default function Testimonials({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = ['desktop', 'tablet', 'mobile'].includes(deviceType)
        ? deviceType
        : 'desktop';
    const testimonials = settings?.themeTestimonials || {};
    const columns = {
        desktop: Number(testimonials?.columns?.desktop ?? 3),
        tablet: Number(testimonials?.columns?.tablet ?? 2),
        mobile: Number(testimonials?.columns?.mobile ?? 1),
    };

    const update = (key, value) => {
        onChange('themeTestimonials', {
            ...testimonials,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Testimonials Layout">
                <RangeControl
                    label="Content Width"
                    value={Number(testimonials?.contentWidth ?? 1152)}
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
                    max={3}
                    onChange={(value) => update('columns', {
                        ...columns,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label="Card Gap"
                    value={Number(testimonials?.gap ?? 24)}
                    min={0}
                    max={80}
                    suffix="px"
                    onChange={(value) => update('gap', value)}
                />
                <RangeControl
                    label="Card Radius"
                    value={Number(testimonials?.cardRadius ?? 20)}
                    min={0}
                    max={50}
                    suffix="px"
                    onChange={(value) => update('cardRadius', value)}
                />
            </GroupHeader>

            <GroupHeader title="Testimonials Colors">
                <div className="space-y-3">
                    <ColorControl label="Eyebrow" value={testimonials?.eyebrowColor || '#4F46E5'} onChange={(value) => update('eyebrowColor', value)} />
                    <ColorControl label="Section Title" value={testimonials?.titleColor || '#0B1220'} onChange={(value) => update('titleColor', value)} />
                    <ColorControl label="Card Background" value={testimonials?.cardBackground || '#F6F7FB'} onChange={(value) => update('cardBackground', value)} />
                    <ColorControl label="Card Border" value={testimonials?.cardBorder || '#EEF0F6'} onChange={(value) => update('cardBorder', value)} />
                    <ColorControl label="Quote Text" value={testimonials?.quoteColor || '#333B4D'} onChange={(value) => update('quoteColor', value)} />
                    <ColorControl label="Name" value={testimonials?.nameColor || '#0B1220'} onChange={(value) => update('nameColor', value)} />
                    <ColorControl label="Role" value={testimonials?.roleColor || '#5B6478'} onChange={(value) => update('roleColor', value)} />
                    <ColorControl label="Avatar Background" value={testimonials?.avatarBackground || '#EEF2FF'} onChange={(value) => update('avatarBackground', value)} />
                    <ColorControl label="Avatar Initials" value={testimonials?.avatarColor || '#4F46E5'} onChange={(value) => update('avatarColor', value)} />
                </div>
            </GroupHeader>
        </>
    );
}
