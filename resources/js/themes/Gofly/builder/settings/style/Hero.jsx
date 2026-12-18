import AlignmentControl from '@backend/builder/settings/controls/AlignmentControl';
import ColorControl from '@backend/builder/settings/controls/ColorControl';
import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import RangeControl from '@backend/builder/settings/controls/RangeControl';

export default function Hero({ settings = {}, onChange }) {
    const hero = settings?.themeHero || {};

    const update = (key, value) => {
        onChange('themeHero', {
            ...hero,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Hero Layout">
                <RangeControl
                    label="Content Width"
                    value={Number(hero?.contentWidth ?? 880)}
                    min={480}
                    max={1440}
                    step={10}
                    suffix="px"
                    onChange={(value) => update('contentWidth', value)}
                />
                <AlignmentControl
                    label="Content Alignment"
                    values={hero?.alignment || {}}
                    defaultValue="center"
                    onChange={(value) => update('alignment', value)}
                />
            </GroupHeader>

            <GroupHeader title="Hero Colors">
                <div className="space-y-3">
                    <ColorControl label="Title" value={hero?.titleColor || '#FFFFFF'} onChange={(value) => update('titleColor', value)} />
                    <ColorControl label="Subtitle" value={hero?.subtitleColor || '#C9CEDB'} onChange={(value) => update('subtitleColor', value)} />
                    <ColorControl label="Badge Accent" value={hero?.accentColor || '#5EEAD4'} onChange={(value) => update('accentColor', value)} />
                    <ColorControl label="Primary Button Background" value={hero?.buttonBackground || '#4F46E5'} onChange={(value) => update('buttonBackground', value)} />
                    <ColorControl label="Primary Button Text" value={hero?.buttonTextColor || '#FFFFFF'} onChange={(value) => update('buttonTextColor', value)} />
                    <ColorControl label="Secondary Button Text" value={hero?.secondaryButtonText || '#FFFFFF'} onChange={(value) => update('secondaryButtonText', value)} />
                </div>
            </GroupHeader>

            <GroupHeader title="Hero Button">
                <RangeControl
                    label="Corner Radius"
                    value={Number(hero?.buttonRadius ?? 12)}
                    min={0}
                    max={40}
                    suffix="px"
                    onChange={(value) => update('buttonRadius', value)}
                />
            </GroupHeader>
        </>
    );
}
