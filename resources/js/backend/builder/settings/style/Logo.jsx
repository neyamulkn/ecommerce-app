import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

export default function LogoStyle({ settings = {}, onChange }) {
    const logo = settings?.logo || {};

    const updateLogo = (key, value) => {
        onChange('logo', {
            ...logo,
            [key]: value,
        });
    };

    return (
        <GroupHeader title="Logo Style">
            <RangeControl
                label="Logo Width"
                value={Number(logo?.width ?? 120)}
                min={40}
                max={400}
                suffix="px"
                onChange={(value) => updateLogo('width', value)}
            />
            <RangeControl
                label="Logo Height"
                value={Number(logo?.height ?? 40)}
                min={20}
                max={200}
                suffix="px"
                onChange={(value) => updateLogo('height', value)}
            />
            <SelectControl
                label="Image Fit"
                value={logo?.objectFit || 'contain'}
                onChange={(value) => updateLogo('objectFit', value)}
                options={[
                    { value: 'contain', label: 'Fit inside' },
                    { value: 'cover', label: 'Fill area' },
                ]}
            />
        </GroupHeader>
    );
}
