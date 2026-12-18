import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from "lucide-react";

import { useBuilderDevice } from "@backend/contexts/BuilderContext";

import ColorControl from "../controls/ColorControl";
import GroupHeader from "../controls/GroupHeader";
import RangeControl from "../controls/RangeControl";
import SelectControl from "../controls/SelectControl";
import ToggleControl from "../controls/ToggleControl";
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from "../utils/responsiveValues";

const DISPLAY_MODES = [
    { value: "grid", label: "Grid" },
    { value: "list", label: "List" },
    { value: "carousel", label: "Carousel" },
    { value: "marquee", label: "Auto-scrolling" },
];

const activeDeviceName = (value) =>
    ["desktop", "tablet", "mobile"].includes(value) ? value : "desktop";

const DeviceIcon = ({ device }) => {
    if (device === "mobile") return <MonitorSmartphone className="h-3 w-3" />;
    if (device === "tablet") return <TabletSmartphoneIcon className="h-3 w-3" />;
    return <Monitor className="h-3 w-3" />;
};

export default function TestimonialStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = activeDeviceName(deviceType);
    const displayMode = ["grid", "list", "carousel", "marquee"].includes(settings?.displayMode)
        ? settings.displayMode
        : "grid";
    const columnsByDevice = toResponsiveObject(settings?.columnsByDevice);
    const activeColumns = Number(
        getResponsiveValue(columnsByDevice, activeDevice, settings?.columns ?? 3)
    );
    const items = Array.isArray(content.testimonials) ? content.testimonials : [];
    const saved = content.sourceMode === 'saved';
    const hasField = (key) => saved || items.some((item) => hasContent(item?.[key]));
    const hasReviews = saved || items.some((item) => hasContent([item?.quote, item?.name]));
    const hasCustomer = hasField('name') || hasField('avatar') || hasField('role');

    return (
        <div className="space-y-2">
            {hasReviews ? <section className="rounded-xl border border-blue-100 bg-linear-to-br from-blue-50 to-white p-3 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                        <h3 className="text-xs font-bold text-slate-800">Testimonial Layout</h3>
                        <p className="mt-0.5 text-[10px] text-slate-500">
                            Choose how customer reviews are displayed.
                        </p>
                    </div>
                    <span className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-semibold capitalize text-blue-600 shadow-sm">
                        <DeviceIcon device={activeDevice} />
                    </span>
                </div>

                <div className="flex  gap-1 rounded-lg bg-slate-100 p-1">
                    {DISPLAY_MODES.map((mode) => (
                        <button
                            key={mode.value}
                            type="button"
                            onClick={() => onChange("displayMode", mode.value)}
                            className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${displayMode === mode.value ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                        >
                            {mode.label}
                        </button>
                    ))}
                </div>

                {!["list", "marquee"].includes(displayMode) ? (
                    <div className="mt-3">
                        <RangeControl
                            label={displayMode === "carousel" ? "Reviews per slide" : "Columns"}
                            value={Number.isFinite(activeColumns) ? activeColumns : 3}
                            min={1}
                            max={4}
                            step={1}
                            onChange={(value) =>
                                onChange("columnsByDevice", {
                                    ...columnsByDevice,
                                    [activeDevice]: value,
                                })
                            }
                        />
                    </div>
                ) : null}

                {displayMode === "carousel" ? (
                    <div className="mt-3 space-y-3 border-t border-blue-100 pt-3">
                        <div>
                            <h4 className="text-[11px] font-bold text-slate-700">
                                Carousel Controls
                            </h4>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                                Set movement and visitor controls.
                            </p>
                        </div>
                        <ToggleControl
                            label="Auto Play"
                            checked={settings?.carouselAutoplay !== false}
                            onChange={(value) => onChange("carouselAutoplay", value)}
                        />
                        <ToggleControl
                            label="Show Arrows"
                            checked={settings?.carouselShowArrows !== false}
                            onChange={(value) => onChange("carouselShowArrows", value)}
                        />
                        <ToggleControl
                            label="Show Dots"
                            checked={settings?.carouselShowDots !== false}
                            onChange={(value) => onChange("carouselShowDots", value)}
                        />
                        <ToggleControl
                            label="Pause When Hovered"
                            checked={settings?.pauseOnHover !== false}
                            onChange={(value) => onChange("pauseOnHover", value)}
                        />
                        <RangeControl
                            label="Slide Speed"
                            value={Number(settings?.carouselSpeed ?? 450)}
                            min={150}
                            max={1500}
                            step={50}
                            suffix="ms"
                            onChange={(value) => onChange("carouselSpeed", value)}
                        />
                    </div>
                ) : null}

                {displayMode === "marquee" ? (
                    <div className="mt-3 space-y-3 border-t border-blue-100 pt-3">
                        <div>
                            <h4 className="text-[11px] font-bold text-slate-700">
                                Auto-scrolling Controls
                            </h4>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                                Set review width and movement. A lower scroll time moves faster.
                            </p>
                        </div>
                        <RangeControl
                            label="Review Width"
                            value={Number(settings?.marqueeCardWidth ?? 320)}
                            min={240}
                            max={560}
                            step={10}
                            suffix="px"
                            onChange={(value) => onChange("marqueeCardWidth", value)}
                        />
                        <RangeControl
                            label="Full Scroll Time"
                            value={Number(settings?.marqueeDuration ?? 40)}
                            min={12}
                            max={120}
                            suffix="s"
                            onChange={(value) => onChange("marqueeDuration", value)}
                        />
                        <ToggleControl
                            label="Pause When Hovered"
                            checked={settings?.pauseOnHover !== false}
                            onChange={(value) => onChange("pauseOnHover", value)}
                        />
                    </div>
                ) : null}
            </section> : null}

            <GroupHeader title="Section" visible={hasContent([content.title, content.subtitle, content.eyebrow])} defaultOpen={false}>
                <SelectControl
                    label="Alignment"
                    value={settings?.headingAlign || "left"}
                    onChange={(value) => onChange("headingAlign", value)}
                    options={[
                        { value: "left", label: "Left" },
                        { value: "center", label: "Center" },
                        { value: "right", label: "Right" },
                    ]}
                />
                <RangeControl
                    label="Content Width"
                    value={Number(settings?.contentWidth ?? 1152)}
                    min={320}
                    max={1800}
                    step={8}
                    suffix="px"
                    onChange={(value) => onChange("contentWidth", value)}
                />
                <RangeControl
                    visible={hasContent(content.title)} label="Heading Size"
                    value={Number(settings?.headingSize ?? 40)}
                    min={18}
                    max={80}
                    suffix="px"
                    onChange={(value) => onChange("headingSize", value)}
                />
                <RangeControl
                    visible={hasContent(content.subtitle)} label="Description Size"
                    value={Number(settings?.descriptionSize ?? 16)}
                    min={10}
                    max={32}
                    suffix="px"
                    onChange={(value) => onChange("descriptionSize", value)}
                />
                <ColorControl
                    visible={hasContent(content.eyebrow)} label="Section Label"
                    value={settings?.eyebrowColor || "#2563eb"}
                    onChange={(value) => onChange("eyebrowColor", value)}
                    defaultColor="#2563eb"
                />
                <ColorControl
                    visible={hasContent(content.title)} label="Heading"
                    value={settings?.headingColor || "#0f172a"}
                    onChange={(value) => onChange("headingColor", value)}
                    defaultColor="#0f172a"
                />
                <ColorControl
                    visible={hasContent(content.subtitle)} label="Description"
                    value={settings?.descriptionColor || "#64748b"}
                    onChange={(value) => onChange("descriptionColor", value)}
                    defaultColor="#64748b"
                />
            </GroupHeader>

            <GroupHeader title="Rating Summary" visible={hasContent([content.ratingLogo, content.rating, content.ratingStars, content.reviewText])} defaultOpen={false}>
                <RangeControl visible={hasContent(content.ratingLogo)} label="Logo width" value={settings.summaryLogoWidth ?? 110} min={24} max={300} suffix="px" onChange={(value) => onChange('summaryLogoWidth', value)} />
                <RangeControl visible={hasContent(content.ratingLogo)} label="Logo height" value={settings.summaryLogoHeight ?? 26} min={16} max={100} suffix="px" onChange={(value) => onChange('summaryLogoHeight', value)} />
                <RangeControl label="Content gap" value={settings.summaryGap ?? 10} min={0} max={40} suffix="px" onChange={(value) => onChange('summaryGap', value)} />
                <RangeControl visible={hasContent([content.rating, content.reviewText])} label="Text size" value={settings.summaryTextSize ?? 16} min={10} max={32} suffix="px" onChange={(value) => onChange('summaryTextSize', value)} />
                <ColorControl visible={hasContent([content.rating, content.reviewText])} label="Text color" value={settings.summaryTextColor || '#000000'} onChange={(value) => onChange('summaryTextColor', value)} />
                <ColorControl visible={hasContent([content.rating, content.ratingStars])} label="Rating color" value={settings.summaryRatingColor || settings.ratingColor || '#00aa6c'} onChange={(value) => onChange('summaryRatingColor', value)} />
            </GroupHeader>

            <GroupHeader title="Review Card" visible={hasReviews} defaultOpen>
                <SelectControl
                    label="Content Alignment"
                    value={settings?.cardAlign || "left"}
                    onChange={(value) => onChange("cardAlign", value)}
                    options={[
                        { value: "left", label: "Left" },
                        { value: "center", label: "Center" },
                        { value: "right", label: "Right" },
                    ]}
                />
                <RangeControl
                    label="Card Gap"
                    value={Number(settings?.cardGap ?? 20)}
                    min={0}
                    max={80}
                    suffix="px"
                    onChange={(value) => onChange("cardGap", value)}
                />
                <RangeControl
                    label="Padding"
                    value={Number(settings?.cardPadding ?? 24)}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => onChange("cardPadding", value)}
                />
                <RangeControl
                    label="Corner Radius"
                    value={Number(settings?.cardRadius ?? 22)}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => onChange("cardRadius", value)}
                />
                <RangeControl
                    label="Border Width"
                    value={Number(settings?.cardBorderWidth ?? 1)}
                    min={0}
                    max={8}
                    suffix="px"
                    onChange={(value) => onChange("cardBorderWidth", value)}
                />
                <SelectControl
                    label="Shadow"
                    value={settings?.cardShadow || "soft"}
                    onChange={(value) => onChange("cardShadow", value)}
                    options={[
                        { value: "none", label: "None" },
                        { value: "soft", label: "Soft" },
                        { value: "strong", label: "Strong" },
                    ]}
                />
                <ColorControl
                    label="Background"
                    value={settings?.cardBackground ?? "#ffffff"}
                    onChange={(value) => onChange("cardBackground", value)}
                    defaultColor="transparent"
                />
                <ColorControl
                    label="Border"
                    value={settings?.cardBorderColor ?? "#e2e8f0"}
                    onChange={(value) => onChange("cardBorderColor", value)}
                    defaultColor="transparent"
                />
                {settings?.cardShadow !== "none" ? (
                    <ColorControl
                        label="Shadow Color"
                        value={settings?.shadowColor || "#0f172a"}
                        onChange={(value) => onChange("shadowColor", value)}
                        defaultColor="#0f172a"
                    />
                ) : null}
            </GroupHeader>

            <GroupHeader title="Review Text" visible={hasReviews} defaultOpen={false}>
                <RangeControl
                    visible={hasField('quote')} label="Review Size"
                    value={Number(settings?.quoteFontSize ?? 15)}
                    min={11}
                    max={32}
                    suffix="px"
                    onChange={(value) => onChange("quoteFontSize", value)}
                />
                <RangeControl
                    visible={hasField('name')} label="Customer Name Size"
                    value={Number(settings?.nameFontSize ?? 14)}
                    min={11}
                    max={28}
                    suffix="px"
                    onChange={(value) => onChange("nameFontSize", value)}
                />
                <RangeControl
                    visible={hasField('role') && settings.showRole !== false} label="Role / Tag Size"
                    value={Number(settings?.roleFontSize ?? 12)}
                    min={9}
                    max={22}
                    suffix="px"
                    onChange={(value) => onChange("roleFontSize", value)}
                />
                <ColorControl
                    visible={hasField('quote')} label="Review"
                    value={settings?.quoteColor || "#334155"}
                    onChange={(value) => onChange("quoteColor", value)}
                    defaultColor="#334155"
                />
                <ColorControl
                    visible={hasField('name')} label="Customer Name"
                    value={settings?.nameColor || "#0f172a"}
                    onChange={(value) => onChange("nameColor", value)}
                    defaultColor="#0f172a"
                />
                <ColorControl
                    visible={hasField('role') && settings.showRole !== false} label="Role / Tag"
                    value={settings?.roleColor || "#64748b"}
                    onChange={(value) => onChange("roleColor", value)}
                    defaultColor="#64748b"
                />
                <ColorControl
                    visible={hasField('rating') && settings.showRating !== false} label="Rating"
                    value={settings?.ratingColor || "#f59e0b"}
                    onChange={(value) => onChange("ratingColor", value)}
                    defaultColor="#f59e0b"
                />
                <ColorControl
                    visible={hasField('quote') && settings.showQuoteIcon !== false} label="Quote Icon"
                    value={settings?.accentColor || "#2563eb"}
                    onChange={(value) => onChange("accentColor", value)}
                    defaultColor="#2563eb"
                />
                <ToggleControl
                    visible={hasField('rating')} label="Show Rating"
                    checked={settings?.showRating !== false}
                    onChange={(value) => onChange("showRating", value)}
                />
                <ToggleControl
                    visible={hasField('quote')} label="Show Quote Icon"
                    checked={settings?.showQuoteIcon !== false}
                    onChange={(value) => onChange("showQuoteIcon", value)}
                />
            </GroupHeader>

            <GroupHeader title="Customer" visible={hasCustomer} defaultOpen={false}>
                <ToggleControl
                    visible={hasField('avatar') || hasField('name')} label="Show Image / Initial"
                    checked={settings?.showAvatar !== false}
                    onChange={(value) => onChange("showAvatar", value)}
                />
                <ToggleControl
                    visible={hasField('role')} label="Show Role / Tag"
                    checked={settings?.showRole !== false}
                    onChange={(value) => onChange("showRole", value)}
                />
                {settings?.showAvatar !== false && (hasField('avatar') || hasField('name')) ? (
                    <>
                        <RangeControl
                            label="Image / Initial Size"
                            value={Number(settings?.avatarSize ?? 44)}
                            min={24}
                            max={96}
                            suffix="px"
                            onChange={(value) => onChange("avatarSize", value)}
                        />
                        <SelectControl
                            label="Shape"
                            value={settings?.avatarShape || "round"}
                            onChange={(value) => onChange("avatarShape", value)}
                            options={[
                                { value: "round", label: "Round" },
                                { value: "square", label: "Rounded Square" },
                            ]}
                        />
                        <ColorControl
                            visible={saved || items.some((item) => hasContent(item?.name) && !hasContent(item?.avatar))} label="Initial Background"
                            value={settings?.avatarBackground || "#2563eb"}
                            onChange={(value) => onChange("avatarBackground", value)}
                            defaultColor="#2563eb"
                        />
                        <ColorControl
                            visible={saved || items.some((item) => hasContent(item?.name) && !hasContent(item?.avatar))} label="Initial Text"
                            value={settings?.avatarTextColor || "#ffffff"}
                            onChange={(value) => onChange("avatarTextColor", value)}
                            defaultColor="#ffffff"
                        />
                    </>
                ) : null}
            </GroupHeader>

        </div>
    );
}
