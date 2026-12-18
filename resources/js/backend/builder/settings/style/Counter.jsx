import { useBuilderDevice } from "@backend/contexts/BuilderContext";

import { hasContent } from '../utils/contentVisibility';
import TypographyStyleControls from "./shared/TypographyStyleControls";
import ColorControl from "../controls/ColorControl";
import DeviceLabel from "../controls/DeviceLabel";
import GroupHeader from "../controls/GroupHeader";
import RangeControl from "../controls/RangeControl";
import SelectControl from "../controls/SelectControl";

export default function CounterStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const design = settings.counter || {};
    const update = (key, value) => onChange("counter", { ...design, [key]: value });

    return (
        <>
            <TypographyStyleControls
                settings={settings}
                onChange={onChange}
                title="Counter Typography"
                showFontSize={false}
                defaults={{ color: "#111827", fontSize: 40, fontWeight: 700, lineHeight: 1 }}
            />
            <GroupHeader title="Responsive Number Size">
                <RangeControl
                    label={<DeviceLabel>Number size</DeviceLabel>}
                    value={
                        design.numberSize?.[deviceType] ??
                        design.numberSize?.desktop ??
                        settings.fontStyle?.fontSize ??
                        40
                    }
                    min={8}
                    max={160}
                    suffix="px"
                    onChange={(value) =>
                        update("numberSize", { ...design.numberSize, [deviceType]: value })
                    }
                />
            </GroupHeader>
            <GroupHeader title="Label & Spacing" visible={hasContent(content.label)}>
                <SelectControl
                    label="Label position"
                    value={design.labelPosition || "below"}
                    options={[
                        { value: "below", label: "Below number" },
                        { value: "above", label: "Above number" },
                    ]}
                    onChange={(value) => update("labelPosition", value)}
                />
                <ColorControl
                    label="Label color"
                    value={design.labelColor || "#4b5563"}
                    onChange={(value) => update("labelColor", value)}
                />
                <RangeControl
                    label={<DeviceLabel>Label size</DeviceLabel>}
                    value={design.labelSize?.[deviceType] ?? design.labelSize?.desktop ?? 16}
                    min={10}
                    max={48}
                    suffix="px"
                    onChange={(value) =>
                        update("labelSize", { ...design.labelSize, [deviceType]: value })
                    }
                />
                <SelectControl
                    label="Label weight"
                    value={String(design.labelWeight || 400)}
                    options={[
                        { value: "400", label: "Normal" },
                        { value: "500", label: "Medium" },
                        { value: "600", label: "Semibold" },
                        { value: "700", label: "Bold" },
                    ]}
                    onChange={(value) => update("labelWeight", Number(value))}
                />
                <RangeControl
                    label="Label line height"
                    value={design.labelLineHeight ?? 1.6}
                    min={1}
                    max={2.5}
                    step={0.1}
                    onChange={(value) => update("labelLineHeight", value)}
                />
                <RangeControl
                    label={<DeviceLabel>Number / label gap</DeviceLabel>}
                    value={design.gap?.[deviceType] ?? design.gap?.desktop ?? 12}
                    min={0}
                    max={80}
                    suffix="px"
                    onChange={(value) => update("gap", { ...design.gap, [deviceType]: value })}
                />

            </GroupHeader>
            <GroupHeader title="Prefix / Suffix" visible={hasContent([content.prefix, content.suffix])}>
                <RangeControl
                    label="Prefix / suffix gap"
                    value={design.affixGap ?? 0}
                    min={0}
                    max={32}
                    suffix="px"
                    onChange={(value) => update("affixGap", value)}
                />
            </GroupHeader>
        </>
    );
}
