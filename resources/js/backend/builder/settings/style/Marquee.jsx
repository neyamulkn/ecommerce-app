import { Monitor, MonitorSmartphone, TabletSmartphone } from "lucide-react";

import { useBuilderDevice } from "@backend/contexts/BuilderContext";

import ColorControl from "../controls/ColorControl";
import GroupHeader from "../controls/GroupHeader";
import RangeControl from "../controls/RangeControl";
import SelectControl from "../controls/SelectControl";
import ToggleControl from "../controls/ToggleControl";
import { getResponsiveValue, toResponsiveObject } from "../utils/responsiveValues";

export default function MarqueeStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const device = ["desktop", "tablet", "mobile"].includes(deviceType) ? deviceType : "desktop";
    const design = settings.marquee || {};
    const items = Array.isArray(content.items) ? content.items : [];
    const hasLabel = items.some((item) => String(item?.label || "").trim());
    const hasIcon = items.some((item) => item?.media?.imageSource === "icon" && item.media.image);
    const hasImage = items.some(
        (item) => ["url", "upload"].includes(item?.media?.imageSource) && item.media.image
    );
    const hasMedia = hasIcon || hasImage;
    const update = (key, value) => onChange("marquee", { ...design, [key]: value });
    const value = (key, fallback) => getResponsiveValue(design[key], device, fallback);
    const updateResponsive = (key, next) =>
        update(key, { ...toResponsiveObject(design[key]), [device]: next });
    const DeviceIcon =
        device === "mobile" ? MonitorSmartphone : device === "tablet" ? TabletSmartphone : Monitor;
    const label = (text) => (
        <span className="flex items-center gap-1">
            {text}
            <DeviceIcon className="h-3 w-3 text-blue-500" />
        </span>
    );
    const alignments = [
        { value: "left", label: "Left" },
        { value: "center", label: "Center" },
        { value: "right", label: "Right" },
    ];

    return (
        <>
            <GroupHeader title="Layout">
                {hasMedia && hasLabel ? (
                    <>
                        {" "}
                        <SelectControl
                            label={label("Media position")}
                            value={value("mediaPosition", "left")}
                            options={[
                                { value: "left", label: "Left of label" },
                                { value: "right", label: "Right of label" },
                                { value: "top", label: "Above label" },
                                { value: "bottom", label: "Below label" },
                            ]}
                            onChange={(next) => updateResponsive("mediaPosition", next)}
                        />
                    </>
                ) : null}
                {hasMedia &&
                hasLabel &&
                ["top", "bottom"].includes(value("mediaPosition", "left")) ? (
                    <SelectControl
                        label={label("Media alignment")}
                        value={value("mediaAlignment", "center")}
                        options={alignments}
                        onChange={(next) => updateResponsive("mediaAlignment", next)}
                    />
                ) : null}
                {hasMedia ? (
                    <>
                        <RangeControl
                            label={label("Logo width (0 = automatic)")}
                            value={value("mediaWidth", 0)}
                            min={0}
                            max={300}
                            suffix="px"
                            onChange={(next) => updateResponsive("mediaWidth", next)}
                        />
                    </>
                ) : null}
                {hasMedia ? (
                    <>
                        {" "}
                        <RangeControl
                            label={label("Media height / icon size")}
                            value={value("mediaSize", 50)}
                            min={12}
                            max={240}
                            suffix="px"
                            onChange={(next) => updateResponsive("mediaSize", next)}
                        />
                    </>
                ) : null}
                {hasMedia && hasLabel ? (
                    <>
                        {" "}
                        <RangeControl
                            label={label("Media / label gap")}
                            value={value("contentGap", 12)}
                            min={0}
                            max={80}
                            suffix="px"
                            onChange={(next) => updateResponsive("contentGap", next)}
                        />
                    </>
                ) : null}
                <RangeControl
                    label={label("Item gap")}
                    value={value("itemGap", 60)}
                    min={0}
                    max={240}
                    suffix="px"
                    onChange={(next) => updateResponsive("itemGap", next)}
                />
                {hasImage ? (
                    <>
                        {" "}
                        <ToggleControl
                            label="Grayscale images"
                            checked={Boolean(design.grayscale)}
                            onChange={(next) => update("grayscale", next)}
                        />
                    </>
                ) : null}
            </GroupHeader>
            <GroupHeader title="Item Border">
                <SelectControl
                    label="Border style"
                    value={design.itemBorderStyle || "none"}
                    options={[
                        { value: "none", label: "None" },
                        { value: "solid", label: "Solid" },
                        { value: "dashed", label: "Dashed" },
                        { value: "dotted", label: "Dotted" },
                    ]}
                    onChange={(next) => update("itemBorderStyle", next)}
                />
                {design.itemBorderStyle && design.itemBorderStyle !== "none" ? (
                    <>
                        <RangeControl
                            label="Border width"
                            value={design.itemBorderWidth ?? 1}
                            min={0}
                            max={10}
                            suffix="px"
                            onChange={(next) => update("itemBorderWidth", next)}
                        />
                        <ColorControl
                            label="Border color"
                            value={design.itemBorderColor || "#e5e7eb"}
                            onChange={(next) => update("itemBorderColor", next)}
                        />
                    </>
                ) : null}
                <RangeControl
                    label="Corner radius"
                    value={design.itemBorderRadius ?? 0}
                    min={0}
                    max={999}
                    suffix="px"
                    onChange={(next) => update("itemBorderRadius", next)}
                />
                <RangeControl
                    label={label("Item width (0 = fit content)")}
                    value={value("itemWidth", 0)}
                    min={0}
                    max={400}
                    suffix="px"
                    onChange={(next) => updateResponsive("itemWidth", next)}
                />
                <RangeControl
                    label={label("Item height (0 = fit content)")}
                    value={value("itemHeight", 0)}
                    min={0}
                    max={240}
                    suffix="px"
                    onChange={(next) => updateResponsive("itemHeight", next)}
                />
                <RangeControl
                    label={label("Horizontal padding")}
                    value={value("itemPaddingX", 0)}
                    min={0}
                    max={100}
                    suffix="px"
                    onChange={(next) => updateResponsive("itemPaddingX", next)}
                />
                <RangeControl
                    label={label("Vertical padding")}
                    value={value("itemPaddingY", 0)}
                    min={0}
                    max={100}
                    suffix="px"
                    onChange={(next) => updateResponsive("itemPaddingY", next)}
                />
            </GroupHeader>
            {hasLabel || hasIcon ? (
                <>
                    {" "}
                    <GroupHeader title="Labels & Icons">
                        {hasLabel ? (
                            <>
                                {" "}
                                <RangeControl
                                    label={label("Label size")}
                                    value={value("labelSize", 16)}
                                    min={8}
                                    max={72}
                                    suffix="px"
                                    onChange={(next) => updateResponsive("labelSize", next)}
                                />
                                <SelectControl
                                    label="Label weight"
                                    value={String(design.labelWeight || 500)}
                                    options={[
                                        { value: "400", label: "Normal" },
                                        { value: "500", label: "Medium" },
                                        { value: "600", label: "Semibold" },
                                        { value: "700", label: "Bold" },
                                    ]}
                                    onChange={(next) => update("labelWeight", Number(next))}
                                />
                                <ColorControl
                                    label="Label color"
                                    value={design.labelColor || "#050505"}
                                    onChange={(next) => update("labelColor", next)}
                                />
                            </>
                        ) : null}
                        {hasIcon ? (
                            <>
                                {" "}
                                <ColorControl
                                    label="Icon color"
                                    value={design.iconColor || "#050505"}
                                    onChange={(next) => update("iconColor", next)}
                                />
                            </>
                        ) : null}
                    </GroupHeader>
                </>
            ) : null}
            {String(content.title || "").trim() ? (
                <>
                    {" "}
                    <GroupHeader title="Title">
                        <SelectControl
                            label={label("Alignment")}
                            value={value("titleAlign", "center")}
                            options={alignments}
                            onChange={(next) => updateResponsive("titleAlign", next)}
                        />
                        <RangeControl
                            label={label("Font size")}
                            value={value("titleSize", 20)}
                            min={12}
                            max={72}
                            suffix="px"
                            onChange={(next) => updateResponsive("titleSize", next)}
                        />
                        <RangeControl
                            label={label("Bottom gap")}
                            value={value("titleGap", 32)}
                            min={0}
                            max={120}
                            suffix="px"
                            onChange={(next) => updateResponsive("titleGap", next)}
                        />
                        <ColorControl
                            label="Color"
                            value={design.titleColor || "#050505"}
                            onChange={(next) => update("titleColor", next)}
                        />
                    </GroupHeader>
                </>
            ) : null}
            <GroupHeader title="Motion">
                <SelectControl
                    label="Direction"
                    value={design.direction || "left"}
                    options={[
                        { value: "left", label: "Move left" },
                        { value: "right", label: "Move right" },
                    ]}
                    onChange={(next) => update("direction", next)}
                />
                <RangeControl
                    label="Duration (higher = slower)"
                    value={design.duration ?? 30}
                    min={5}
                    max={120}
                    suffix="s"
                    onChange={(next) => update("duration", next)}
                />
                <ToggleControl
                    label="Pause on hover"
                    checked={design.pauseOnHover !== false}
                    onChange={(next) => update("pauseOnHover", next)}
                />
            </GroupHeader>
        </>
    );
}
