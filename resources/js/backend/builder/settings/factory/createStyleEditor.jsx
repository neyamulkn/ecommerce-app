import ColorControl from '@backend/builder/settings/controls/ColorControl';
import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import RangeControl from '@backend/builder/settings/controls/RangeControl';
import ToggleControl from '@backend/builder/settings/controls/ToggleControl';

/**
 * Builds a style settings panel stored under `settings[key]`:
 *   { colors: [{ name, label }], ranges: [{ name, label, min, max, step, defaultValue }], toggles: [{ name, label }] }
 * Empty colors fall back to the original template CSS, so nothing changes until an editor overrides it.
 */
export default function createStyleEditor(key, config) {
    return function StyleEditor({ settings = {}, onChange }) {
        const values = settings?.[key] || {};
        const update = (name, value) => onChange(key, { ...values, [name]: value });

        return (
            <>
                {(config.toggles || []).length > 0 && (
                    <GroupHeader title="Layout">
                        {config.toggles.map((toggle) => (
                            <ToggleControl
                                key={toggle.name}
                                label={toggle.label}
                                checked={Boolean(values[toggle.name])}
                                onChange={(value) => update(toggle.name, value)}
                            />
                        ))}
                    </GroupHeader>
                )}

                {(config.ranges || []).length > 0 && (
                    <GroupHeader title="Size">
                        <div className="space-y-3">
                            {config.ranges.map((range) => (
                                <RangeControl
                                    key={range.name}
                                    label={range.label}
                                    value={Number(values[range.name] ?? range.defaultValue ?? 0)}
                                    min={range.min ?? 0}
                                    max={range.max ?? 200}
                                    step={range.step ?? 1}
                                    suffix={range.suffix ?? 'px'}
                                    onChange={(value) => update(range.name, value)}
                                />
                            ))}
                        </div>
                    </GroupHeader>
                )}

                {(config.colors || []).length > 0 && (
                    <GroupHeader title="Colors">
                        <div className="space-y-3">
                            {config.colors.map((color) => (
                                <ColorControl
                                    key={color.name}
                                    label={color.label}
                                    value={values[color.name] || ''}
                                    onChange={(value) => update(color.name, value)}
                                />
                            ))}
                        </div>
                    </GroupHeader>
                )}
            </>
        );
    };
}
