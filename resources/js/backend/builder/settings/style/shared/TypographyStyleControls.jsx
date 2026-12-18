import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import AlignmentControl from "../../controls/AlignmentControl";
import ColorControl from "../../controls/ColorControl";
import DeviceLabel from '../../controls/DeviceLabel';
import GroupHeader from "../../controls/GroupHeader";
import RangeControl from "../../controls/RangeControl";
import SelectControl from "../../controls/SelectControl";

export default function TypographyStyleControls({
    settings = {},
    onChange,
    title = "Typography",
    defaults = {},
    showAlignment = true,
    showFontSize = true,
    visible = true,
}) {
    const fontStyle = settings?.fontStyle || {};
    const { deviceType = 'desktop' } = useBuilderDevice();
    const textControl = settings?.textControl || {};

    const updateFontStyle = (key, value) => {
        onChange("fontStyle", {
            ...fontStyle,
            [key]: value,
        });
    };

    const updateTextControl = (key, value) => {
        onChange("textControl", {
            ...textControl,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title={title} visible={visible}>
                <ColorControl
                    label="Text Color"
                    value={textControl?.color || defaults.color || "#111827"}
                    onChange={(value) =>
                        updateTextControl("color", value || defaults.color || "#111827")
                    }
                    defaultColor={defaults.color || "#111827"}
                />
                {showFontSize ? (
                    <RangeControl
                        label={<DeviceLabel>Font Size</DeviceLabel>}
                        value={Number(fontStyle.fontSizeByDevice?.[deviceType] ?? fontStyle.fontSizeByDevice?.desktop ?? fontStyle?.fontSize ?? defaults.fontSize ?? 16)}
                        min={8}
                        max={120}
                        suffix="px"
                        onChange={(value) => updateFontStyle('fontSizeByDevice', { ...fontStyle.fontSizeByDevice, [deviceType]: value })}
                    />
                ) : null}
                <SelectControl
                    label="Font Weight"
                    value={fontStyle?.fontWeight ?? defaults.fontWeight ?? 400}
                    onChange={(value) => updateFontStyle("fontWeight", Number(value))}
                    options={[
                        { value: 300, label: "Light" },
                        { value: 400, label: "Regular" },
                        { value: 500, label: "Medium" },
                        { value: 600, label: "Semi Bold" },
                        { value: 700, label: "Bold" },
                        { value: 800, label: "Extra Bold" },
                    ]}
                />
                <RangeControl
                    label="Line Height"
                    value={Number(fontStyle?.lineHeight ?? defaults.lineHeight ?? 1.5)}
                    min={0.8}
                    max={3}
                    step={0.05}
                    onChange={(value) => updateFontStyle("lineHeight", value)}
                />
                <RangeControl
                    label="Letter Spacing"
                    value={Number(fontStyle?.letterSpacing ?? defaults.letterSpacing ?? 0)}
                    min={-2}
                    max={10}
                    step={0.1}
                    suffix="px"
                    onChange={(value) => updateFontStyle("letterSpacing", value)}
                />
                <SelectControl
                    label="Transform"
                    value={fontStyle?.textTransform || defaults.textTransform || "none"}
                    onChange={(value) => updateFontStyle("textTransform", value)}
                    options={[
                        { value: "none", label: "None" },
                        { value: "uppercase", label: "Uppercase" },
                        { value: "capitalize", label: "Capitalize" },
                        { value: "lowercase", label: "Lowercase" },
                    ]}
                />
            </GroupHeader>

            {showAlignment ? (
                <GroupHeader title="Alignment">
                    <AlignmentControl
                        label="Text Alignment"
                        values={settings?.alignment || {}}
                        onChange={(value) => onChange("alignment", value)}
                    />
                </GroupHeader>
            ) : null}
        </>
    );
}
