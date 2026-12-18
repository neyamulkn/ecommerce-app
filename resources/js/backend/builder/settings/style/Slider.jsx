import { useBuilderDevice } from "@backend/contexts/BuilderContext";

import AlignmentControl from "../controls/AlignmentControl";
import ColorPickerBox from "../controls/ColorPickerBox";
import GroupHeader from "../controls/GroupHeader";
import RangeControl from "../controls/RangeControl";
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from "../utils/responsiveValues";

const getStyleValue = (settings, key, fallback) => settings?.[key] ?? fallback;

export default function SliderStyle({ settings, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = ["desktop", "tablet", "mobile"].includes(deviceType)
        ? deviceType
        : "desktop";
    const overlayOpacity = Number(getStyleValue(settings, "overlayOpacity", 35));
    const contentAnimation = String(
        getStyleValue(settings, "contentAnimation", getStyleValue(settings, "titleAnimation", "none"))
    );
    const intervalSeconds = Number(getStyleValue(settings, "interval", 3500)) / 1000;
    const transitionSeconds =
        Number(getStyleValue(settings, "transitionDuration", 450)) / 1000;
    const animationDurationSeconds =
        Number(getStyleValue(settings, "contentAnimationDuration", 700)) / 1000;
    const animationDelaySeconds =
        Number(getStyleValue(settings, "contentAnimationDelay", 100)) / 1000;
    const sliderWidthPercent = Math.min(
        100,
        Math.max(
            50,
            Number.parseFloat(String(getStyleValue(settings, "sliderWidth", "100%"))) || 100
        )
    );
    const heightByDevice = toResponsiveObject(settings?.heightByDevice);
    const hasStoredHeight = Object.keys(heightByDevice).length > 0
        || String(settings?.sliderHeight || "").trim() !== "";
    const heightMode = getStyleValue(settings, "heightMode", hasStoredHeight ? "custom" : "auto");
    const titleSizeByDevice = toResponsiveObject(settings?.titleSizeByDevice);
    const descriptionSizeByDevice = toResponsiveObject(settings?.descriptionSizeByDevice);
    const contentMaxWidthByDevice = toResponsiveObject(settings?.contentMaxWidthByDevice);
    const contentPaddingByDevice = toResponsiveObject(settings?.contentPaddingByDevice);
    const defaults =
        activeDevice === "mobile"
            ? { height: 320, title: 30, description: 16, width: 520, padding: 28 }
            : activeDevice === "tablet"
              ? { height: 600, title: 48, description: 18, width: 680, padding: 52 }
              : { height: 650, title: 62, description: 19, width: 760, padding: 76 };
    const responsiveDefaults = {
        heightByDevice: { desktop: 650, tablet: 600, mobile: 320 },
        titleSizeByDevice: { desktop: 62, tablet: 48, mobile: 30 },
        descriptionSizeByDevice: { desktop: 19, tablet: 18, mobile: 16 },
        contentMaxWidthByDevice: { desktop: 760, tablet: 680, mobile: 520 },
        contentPaddingByDevice: { desktop: 76, tablet: 52, mobile: 28 },
    };
    const updateResponsive = (key, current, value) => {
        const fallback = responsiveDefaults[key] || {};
        onChange(key, {
            desktop: current?.desktop ?? fallback.desktop,
            tablet: current?.tablet ?? fallback.tablet,
            mobile: current?.mobile ?? fallback.mobile,
            ...current,
            [activeDevice]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Layout & Sizing">
                <RangeControl
                    label="Slider Width"
                    value={sliderWidthPercent}
                    min={50}
                    max={100}
                    suffix="%"
                    onChange={(value) => onChange("sliderWidth", `${value}%`)}
                />

                <div className="mb-2 grid grid-cols-2 gap-2">
                    <label className="text-xs text-gray-700">Height Mode</label>
                    <select
                        value={heightMode}
                        onChange={(event) => onChange("heightMode", event.target.value)}
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                    >
                        <option value="auto">Auto Responsive (Recommended)</option>
                        <option value="custom">Custom Height</option>
                    </select>
                </div>

                {heightMode === "custom" ? (
                    <RangeControl
                        label={`Slider Height (${activeDevice})`}
                        value={Number(
                            getResponsiveValue(heightByDevice, activeDevice, defaults.height)
                        )}
                        min={320}
                        max={900}
                        suffix="px"
                        onChange={(value) => updateResponsive("heightByDevice", heightByDevice, value)}
                    />
                ) : null}

                <RangeControl
                    label="Corner Roundness"
                    value={Number(getStyleValue(settings, "radius", 10))}
                    min={0}
                    max={60}
                    suffix="px"
                    onChange={(value) => onChange("radius", value)}
                />
            </GroupHeader>

            <GroupHeader title="Image & Overlay" visible={(Array.isArray(content.slides) ? content.slides : []).some((slide) => hasContent(slide.image))}>
                <div className="mb-2 grid grid-cols-2 gap-2">
                    <label className="text-xs text-gray-700">Image Fit</label>
                    <select
                        value={getStyleValue(settings, "objectFit", "cover")}
                        onChange={(event) => onChange("objectFit", event.target.value)}
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                    >
                        <option value="cover">Fill the area</option>
                        <option value="contain">Show the full image</option>
                        <option value="fill">Stretch to fit</option>
                    </select>
                </div>

                <ColorControl
                    label="Image Background"
                    value={getStyleValue(settings, "imageBackgroundColor", "#e5e7eb")}
                    onChange={(value) => onChange("imageBackgroundColor", value || "#e5e7eb")}
                    defaultColor="#e5e7eb"
                />

                <div className="mb-2 grid grid-cols-2 gap-2">
                    <label className="text-xs text-gray-700">Image Motion</label>
                    <select
                        value={getStyleValue(settings, "imageAnimation", "none")}
                        onChange={(event) => onChange("imageAnimation", event.target.value)}
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                    >
                        <option value="none">None</option>
                        <option value="gentle-zoom">Gentle Zoom</option>
                        <option value="zoom-out">Zoom Out</option>
                        <option value="pan-left">Pan Left</option>
                        <option value="pan-right">Pan Right</option>
                    </select>
                </div>

                <RangeControl
                    label="Dark Overlay"
                    value={Math.max(0, Math.min(overlayOpacity, 100))}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(value) => onChange("overlayOpacity", value)}
                />
            </GroupHeader>

            <GroupHeader title="Playback & Transition">
                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getStyleValue(settings, "autoplay", true) !== false}
                        onChange={(event) => onChange("autoplay", event.target.checked)}
                    />
                    Play slides automatically
                </label>

                <RangeControl
                    label="Time Per Slide"
                    value={intervalSeconds}
                    min={2}
                    max={15}
                    step={0.5}
                    suffix="s"
                    onChange={(value) => onChange("interval", Math.round(value * 1000))}
                />

                <RangeControl
                    label="Slide Transition Speed"
                    value={transitionSeconds}
                    min={0.1}
                    max={3}
                    step={0.1}
                    suffix="s"
                    onChange={(value) =>
                        onChange("transitionDuration", Math.round(value * 1000))
                    }
                />

                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getStyleValue(settings, "loop", true) !== false}
                        onChange={(event) => onChange("loop", event.target.checked)}
                    />
                    Repeat slides continuously
                </label>

                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={Boolean(getStyleValue(settings, "pauseOnHover", false))}
                        onChange={(event) => onChange("pauseOnHover", event.target.checked)}
                    />
                    Pause when hovered
                </label>
            </GroupHeader>

            <GroupHeader title="Content Animation" visible={(Array.isArray(content.slides) ? content.slides : []).some((slide) => hasContent([slide.title, slide.description, slide.buttonText]))}>
                <div className="mb-2 grid grid-cols-2 gap-2">
                    <label className="text-xs text-gray-700">Animation Style</label>
                    <select
                        value={contentAnimation}
                        onChange={(event) => onChange("contentAnimation", event.target.value)}
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                    >
                        <option value="none">None</option>
                        <option value="fade-up">Fade Up</option>
                        <option value="slide-up">Slide Up</option>
                        <option value="slide-left">Slide From Left</option>
                        <option value="zoom-in">Zoom In</option>
                        <option value="mask-reveal">Mask Reveal (Recommended)</option>
                        <option value="character-reveal">Character Reveal</option>
                    </select>
                </div>
                {contentAnimation !== "none" ? (
                    <>
                        <RangeControl
                            label="Animation Speed"
                            value={animationDurationSeconds}
                            min={0.2}
                            max={2}
                            step={0.1}
                            suffix="s"
                            onChange={(value) =>
                                onChange("contentAnimationDuration", Math.round(value * 1000))
                            }
                        />
                        <RangeControl
                            label="Start Delay"
                            value={animationDelaySeconds}
                            min={0}
                            max={1.5}
                            step={0.1}
                            suffix="s"
                            onChange={(value) =>
                                onChange("contentAnimationDelay", Math.round(value * 1000))
                            }
                        />
                        {contentAnimation === "character-reveal" ? (
                            <RangeControl
                                label="Delay Between Characters"
                                value={Number(getStyleValue(settings, "characterDelay", 35))}
                                min={15}
                                max={120}
                                step={5}
                                suffix="ms"
                                onChange={(value) => onChange("characterDelay", value)}
                            />
                        ) : null}
                        {contentAnimation === "mask-reveal" ? (
                            <ColorControl
                                label="Reveal Accent Color"
                                value={getStyleValue(settings, "contentAnimationAccent", "#00AFCB")}
                                onChange={(value) => onChange("contentAnimationAccent", value || "#00AFCB")}
                                defaultColor="#00AFCB"
                            />
                        ) : null}
                    </>
                ) : null}
            </GroupHeader>

            <GroupHeader title={`Content & Typography (${activeDevice})`}>
                <AlignmentControl
                    label="Content Alignment"
                    values={
                        settings?.alignment || {
                            desktop: getStyleValue(settings, "contentAlign", "center"),
                        }
                    }
                    onChange={(value) => onChange("alignment", value)}
                />

                <RangeControl
                    label="Heading Size"
                    value={Number(
                        getResponsiveValue(titleSizeByDevice, activeDevice, defaults.title)
                    )}
                    min={24}
                    max={96}
                    suffix="px"
                    onChange={(value) =>
                        updateResponsive("titleSizeByDevice", titleSizeByDevice, value)
                    }
                />
                <RangeControl
                    label="Description Size"
                    value={Number(
                        getResponsiveValue(
                            descriptionSizeByDevice,
                            activeDevice,
                            defaults.description
                        )
                    )}
                    min={13}
                    max={30}
                    suffix="px"
                    onChange={(value) =>
                        updateResponsive("descriptionSizeByDevice", descriptionSizeByDevice, value)
                    }
                />
                <RangeControl
                    label="Content Width"
                    value={Number(
                        getResponsiveValue(contentMaxWidthByDevice, activeDevice, defaults.width)
                    )}
                    min={280}
                    max={1100}
                    suffix="px"
                    onChange={(value) =>
                        updateResponsive("contentMaxWidthByDevice", contentMaxWidthByDevice, value)
                    }
                />
                <RangeControl
                    label="Content Padding"
                    value={Number(
                        getResponsiveValue(contentPaddingByDevice, activeDevice, defaults.padding)
                    )}
                    min={16}
                    max={140}
                    suffix="px"
                    onChange={(value) =>
                        updateResponsive("contentPaddingByDevice", contentPaddingByDevice, value)
                    }
                />
                <ColorControl
                    label="Content Text Color"
                    value={getStyleValue(settings, "overlayTextColor", "#ffffff")}
                    onChange={(value) => onChange("overlayTextColor", value || "#ffffff")}
                    defaultColor="#ffffff"
                />
            </GroupHeader>

            <GroupHeader title="Navigation">
                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getStyleValue(settings, "showArrows", true) !== false}
                        onChange={(event) => onChange("showArrows", event.target.checked)}
                    />
                    Show previous and next arrows
                </label>

                <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getStyleValue(settings, "showDots", true) !== false}
                        onChange={(event) => onChange("showDots", event.target.checked)}
                    />
                    Show slide dots
                </label>
            </GroupHeader>

            <GroupHeader title="Button Style" visible={(Array.isArray(content.slides) ? content.slides : []).some((slide) => hasContent(slide.buttonText))}>
                <ColorControl
                    label="Button Background"
                    value={getStyleValue(settings, "buttonColor", "#ffffff")}
                    onChange={(value) => onChange("buttonColor", value || "#ffffff")}
                    defaultColor="#ffffff"
                />
                <ColorControl
                    label="Button Text Color"
                    value={getStyleValue(settings, "buttonTextColor", "#111827")}
                    onChange={(value) => onChange("buttonTextColor", value || "#111827")}
                    defaultColor="#111827"
                />
            </GroupHeader>
        </>
    );
}

function ColorControl({ label, value, onChange, defaultColor }) {
    return (
        <div className="mb-2 flex items-center justify-between rounded border border-gray-200 px-2 py-1.5">
            <span className="text-xs text-gray-700">{label}</span>
            <ColorPickerBox
                value={value}
                onChange={onChange}
                defaultColor={defaultColor}
                resetValue={
                    String(label).toLowerCase().includes("background")
                        ? "unset"
                        : /(text|title|label|icon|description|number)/.test(
                                String(label).toLowerCase()
                            )
                          ? "#000000"
                          : defaultColor
                }
            />
        </div>
    );
}
