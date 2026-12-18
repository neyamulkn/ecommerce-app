import { useBuilderDevice } from "@backend/contexts/BuilderContext";

import ColorControl from "../controls/ColorControl";
import DeviceLabel from "../controls/DeviceLabel";
import GroupHeader from "../controls/GroupHeader";
import RangeControl from "../controls/RangeControl";
import SelectControl from "../controls/SelectControl";
import { hasContent } from '../utils/contentVisibility';

const FONT_OPTIONS = [
    { value: "", label: "Site font" },
    { value: "'Manrope', sans-serif", label: "Manrope" },
    { value: "'DM Sans', sans-serif", label: "DM Sans" },
    { value: "'Plus Jakarta Sans', sans-serif", label: "Plus Jakarta Sans" },
    { value: "'Poppins', sans-serif", label: "Poppins" },
    { value: "'Inter', sans-serif", label: "Inter" },
];

export default function ImageContentStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const value = settings.imageContent || {};
    const hasImage = content.mediaSource !== "none" && Boolean(content.image);
    const position = value.imagePosition || content.mediaPosition || "right";
    const isSplit = hasImage && ["left", "right"].includes(position);
    const update = (key, next) => onChange("imageContent", { ...value, [key]: next });
    const responsiveValue = (key, fallback) =>
        value[key + "ByDevice"]?.[deviceType] ??
        value[key + "ByDevice"]?.desktop ??
        value[key] ??
        fallback;
    const defaultHeightMode = value.imageHeight != null || value.imageHeightByDevice != null || content.imageHeight != null ? 'fixed' : 'auto';
    const autoHeight = responsiveValue('imageHeightMode', defaultHeightMode) === 'auto';
    const range = (key, label, fallback, min, max, suffix = "px") => (
        <RangeControl
            label={<DeviceLabel>{label}</DeviceLabel>}
            value={responsiveValue(key, fallback)}
            min={min}
            max={max}
            suffix={suffix}
            onChange={(next) =>
                update(key + "ByDevice", { ...value[key + "ByDevice"], [deviceType]: next })
            }
        />
    );
    const color = (key, label, fallback) => (
        <ColorControl
            label={label}
            value={value[key] || fallback}
            defaultColor={fallback}
            onChange={(next) => update(key, next)}
        />
    );
    const select = (key, label, fallback, options) => (
        <SelectControl
            label={label}
            value={value[key] || fallback}
            onChange={(next) => update(key, next)}
            options={options.map(([optionValue, optionLabel]) => ({
                value: optionValue,
                label: optionLabel,
            }))}
        />
    );

    return (
        <>
            <GroupHeader title="Layout">
                {(content.description ? ['descriptionGap', 'paragraphGap'] : []).map((key) => <RangeControl key={key} label={key === 'descriptionGap' ? 'Title to description spacing' : 'Paragraph spacing'} value={value[key] ?? (key === 'descriptionGap' ? 16 : 10)} min={0} max={80} suffix="px" onChange={(next) => update(key, next)} />)}
                {hasImage
                    ? select("imagePosition", "Image position", content.mediaPosition || "right", [
                          ["left", "Left"],
                          ["right", "Right"],
                          ["top", "Above text"],
                          ["bottom", "Below text"],
                      ])
                    : null}
                {select("contentAlign", "Text alignment", "left", [
                    ["left", "Left"],
                    ["center", "Center"],
                    ["right", "Right"],
                ])}
                <RangeControl
                    label="Content width"
                    value={value.maxWidth ?? 1180}
                    min={320}
                    max={1600}
                    suffix="px"
                    onChange={(next) => update("maxWidth", next)}
                />

                {hasImage && (!isSplit || deviceType !== "mobile") ? range("imageWidth", "Image width", isSplit ? 50 : 100, 20, isSplit ? 80 : 100, "%") : null}
                {isSplit && deviceType !== "mobile" ? (
                    <>
                        <p className="-mt-2 mb-3 text-xs text-gray-500">
                            Text width:{" "}
                            {100 -
                                Math.min(
                                    80,
                                    Math.max(20, Number(responsiveValue("imageWidth", 50)))
                                )}
                            %
                        </p>
                        {select("verticalAlign", "Vertical alignment", "center", [
                            ["start", "Top"],
                            ["center", "Center"],
                            ["end", "Bottom"],
                        ])}
                    </>
                ) : null}
                {isSplit && deviceType === "mobile"
                    ? select("mobileImagePosition", "Mobile image position", "below", [
                          ["above", "Above text"],
                          ["below", "Below text"],
                      ])
                    : null}
                {hasImage ? (
                    range('gap', 'Image & text spacing', value.gap ?? 48, 0, 120)
                ) : null}
            </GroupHeader>
            {hasImage ? (
                <GroupHeader title="Image">
                    <SelectControl label={<DeviceLabel>Image height</DeviceLabel>} value={responsiveValue('imageHeightMode', defaultHeightMode)}
                        options={[{ value: 'auto', label: 'Auto (original ratio)' }, { value: 'fixed', label: 'Fixed height' }]}
                        onChange={(next) => update('imageHeightModeByDevice', { ...value.imageHeightModeByDevice, [deviceType]: next })} />
                    {!autoHeight ? select("imageObjectFit", "Image fit", content.imageObjectFit || "cover", [
                        ["cover", "Cover"],
                        ["contain", "Contain"],
                        ["fill", "Stretch"],
                    ]) : null}
                    {!autoHeight ? range("imageHeight", "Image height", content.imageHeight ?? 420, 160, 1000) : null}
                    {range("imageRadius", "Corner radius", content.imageRadius ?? 20, 0, 200)}
                </GroupHeader>
            ) : null}
            <GroupHeader title="Image caption" visible={hasImage && hasContent(content.imageCaption)} defaultOpen={false}>
                {range('captionSize', 'Text size', 14, 10, 32)}
                {range('captionGap', 'Image to caption spacing', 8, 0, 80)}
                {color('captionColor', 'Text color', '#64748b')}
                {select('captionAlign', 'Alignment', 'center', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])}
            </GroupHeader>
            {content.eyebrow || content.title || content.description ? (
                <GroupHeader title="Typography">
                    {content.eyebrow ? (
                        <>
                            {color("eyebrowColor", "Short label color", "#2563eb")}
                            {select("eyebrowTransform", "Short label case", "uppercase", [["uppercase", "UPPERCASE"], ["none", "As typed"]])}
                            {select("eyebrowWeight", "Short label weight", "700", [["400", "Regular"], ["500", "Medium"], ["600", "Semi-bold"], ["700", "Bold"]])}
                            {range("eyebrowSize", "Short label size", 12, 11, 24)}
                        </>
                    ) : null}
                    {content.title ? (
                        <>
                            {range("titleSize", "Title size", 40, 24, 80)}
                            {select("titleWeight", "Title weight", "700", [["400", "Regular"], ["500", "Medium"], ["600", "Semi-bold"], ["700", "Bold"], ["800", "Extra bold"]])}
                            {color("titleColor", "Title color", "#111827")}
                        </>
                    ) : null}
                    {content.description ? (
                        <>
                            {range("descriptionSize", "Description size", 17, 13, 32)}
                            <RangeControl
                                label="Description line spacing"
                                value={value.descriptionLineHeight ?? 1.7}
                                min={1}
                                max={2.5}
                                step={0.1}
                                onChange={(next) => update("descriptionLineHeight", next)}
                            />
                            {color("descriptionColor", "Description color", "#4b5563")}
                        </>
                    ) : null}
                    <SelectControl
                        label="Heading font"
                        value={value.headingFont || ""}
                        onChange={(next) => update("headingFont", next)}
                        options={FONT_OPTIONS}
                    />
                    <SelectControl
                        label="Text font"
                        value={value.textFont || ""}
                        onChange={(next) => update("textFont", next)}
                        options={FONT_OPTIONS}
                    />
                </GroupHeader>
            ) : null}

            {String(content.buttonText || "").trim() ? (
                <GroupHeader title="Button">
                    {select('buttonHoverEffect', 'Hover animation', 'fade', [['fade', 'Color fade'], ['slide', 'Sliding text & background']])}
                    {color("buttonHoverBg", "Hover background", value.buttonBg || "#2563eb")}
                    {color("buttonHoverText", "Hover text", value.buttonText || "#ffffff")}
                    <RangeControl label="Button spacing" value={value.buttonGap ?? 24} min={0} max={100} suffix="px" onChange={(next) => update('buttonGap', next)} />
                    {color("buttonBg", "Background color", "#2563eb")}
                    {color("buttonText", "Text color", "#ffffff")}
                    <RangeControl
                        label="Text size"
                        value={value.buttonSize ?? 14}
                        min={11}
                        max={24}
                        suffix="px"
                        onChange={(next) => update("buttonSize", next)}
                    />
                    {select("buttonWeight", "Text weight", "600", [["400", "Regular"], ["500", "Medium"], ["600", "Semi-bold"], ["700", "Bold"]])}
                    <RangeControl
                        label="Corner radius"
                        value={value.buttonRadius ?? 8}
                        min={0}
                        max={100}
                        suffix="px"
                        onChange={(next) => update("buttonRadius", next)}
                    />
                    <RangeControl
                        label="Side padding"
                        value={value.buttonPaddingX ?? 20}
                        min={0}
                        max={64}
                        suffix="px"
                        onChange={(next) => update("buttonPaddingX", next)}
                    />
                    <RangeControl
                        label="Top & bottom padding"
                        value={value.buttonPaddingY ?? 10}
                        min={0}
                        max={48}
                        suffix="px"
                        onChange={(next) => update("buttonPaddingY", next)}
                    />
                </GroupHeader>
            ) : null}
        </>
    );
}
