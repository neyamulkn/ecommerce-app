import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from "lucide-react";

import { useBuilderDevice } from "@backend/contexts/BuilderContext";

import ColorControl from "../controls/ColorControl";
import GroupHeader from "../controls/GroupHeader";
import RangeControl from "../controls/RangeControl";
import SelectControl from "../controls/SelectControl";
import ToggleControl from "../controls/ToggleControl";
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from "../utils/responsiveValues";

const LAYOUTS = [
    { value: "grid", label: "Grid" },
    { value: "masonry", label: "Masonry" },
    { value: "carousel", label: "Carousel" },
];

const getActiveDevice = (deviceType) =>
    ["desktop", "tablet", "mobile"].includes(deviceType) ? deviceType : "desktop";

const getDeviceIcon = (deviceType) => {
    if (deviceType === "mobile") return MonitorSmartphone;
    if (deviceType === "tablet") return TabletSmartphoneIcon;
    return Monitor;
};

export default function GalleryStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const gallery = settings?.gallery || {};
    const layout = gallery?.layout || "grid";
    const columnsByDevice = toResponsiveObject(gallery?.columnsByDevice);
    const activeColumns = Number(getResponsiveValue(columnsByDevice, activeDevice, 3));
    const updateGallery = (key, value) => onChange("gallery", { ...gallery, [key]: value });

    return (
        <div className="space-y-2">
            <section className="rounded-xl border border-blue-100 bg-linear-to-br from-blue-50 to-white p-3 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                    <div>
                        <h3 className="text-xs font-bold text-slate-800">Layout</h3>
                    </div>
                    <span className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-semibold capitalize text-blue-600 shadow-sm">
                        <DeviceIcon className="h-3 w-3" />
                        {activeDevice}
                    </span>
                </div>

                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                    {LAYOUTS.map((item) => (
                        <button
                            key={item.value}
                            type="button"
                            aria-pressed={layout === item.value}
                            onClick={() => updateGallery("layout", item.value)}
                            className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                                layout === item.value
                                    ? "bg-white text-blue-600 shadow-sm"
                                    : "text-slate-500 hover:text-slate-800"
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                <label className="mt-3 block">
                    <span className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                        {layout === "carousel" ? "Items per slide" : "Columns"}
                        <DeviceIcon className="h-3 w-3 text-blue-500" />
                    </span>
                    <input
                        type="number"
                        min={1}
                        max={6}
                        value={Number.isFinite(activeColumns) ? activeColumns : 3}
                        onChange={(event) =>
                            updateGallery("columnsByDevice", {
                                ...columnsByDevice,
                                [activeDevice]: Math.min(
                                    6,
                                    Math.max(1, Number(event.target.value) || 1)
                                ),
                            })
                        }
                        className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"
                    />
                </label>
            </section>

            {layout === "masonry" ? (
                <GroupHeader id="gallery_masonry" title="Masonry Layout" defaultOpen>
                    <SelectControl
                        label="Masonry style"
                        value={gallery.masonryStyle || "natural"}
                        options={[
                            { value: "natural", label: "Original image proportions" },
                            { value: "featured", label: "Featured tiles (large & small)" },
                        ]}
                        onChange={(value) => updateGallery("masonryStyle", value)}
                    />
                    {gallery.masonryStyle === "featured" ? (
                        <>
                            <RangeControl
                                label={
                                    <span className="flex items-center gap-1">
                                        Small tile height{" "}
                                        <DeviceIcon className="h-3 w-3 text-blue-500" />
                                    </span>
                                }
                                value={Number(
                                    getResponsiveValue(gallery.tileHeight, activeDevice, 230)
                                )}
                                min={100}
                                max={500}
                                suffix="px"
                                onChange={(value) =>
                                    updateGallery("tileHeight", {
                                        ...toResponsiveObject(gallery.tileHeight),
                                        [activeDevice]: value,
                                    })
                                }
                            />
                            {activeColumns >= 3 && activeColumns % 2 === 1 ? (
                                <ToggleControl
                                    label="Wider center column"
                                    checked={gallery.wideCenter !== false}
                                    onChange={(value) => updateGallery("wideCenter", value)}
                                />
                            ) : null}
                        </>
                    ) : null}
                </GroupHeader>
            ) : null}

            <GroupHeader id="gallery_media" title="Images & Videos" visible={hasContent(content.items)} defaultOpen>
                <RangeControl
                    label="Gap between items"
                    value={Number(gallery?.itemGap ?? 16)}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => updateGallery("itemGap", value)}
                />
                <RangeControl
                    label="Corner radius"
                    value={Number(gallery?.itemRadius ?? 12)}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(value) => updateGallery("itemRadius", value)}
                />
                {layout !== "masonry" ? (
                    <SelectControl
                        label="Image & video shape"
                        value={gallery?.imageRatio || "square"}
                        onChange={(value) => updateGallery("imageRatio", value)}
                        options={[
                            { value: "square", label: "Square" },
                            { value: "landscape", label: "Landscape" },
                            { value: "portrait", label: "Portrait" },
                        ]}
                    />
                ) : null}
                <SelectControl
                    label="Video play button"
                    value={gallery?.videoIndicator || "play"}
                    onChange={(value) => updateGallery("videoIndicator", value)}
                    options={[
                        { value: "play", label: "Show play button" },
                        { value: "none", label: "Hide" },
                    ]}
                />
                <SelectControl
                    label="Video preview"
                    value={gallery?.videoPreview || "poster"}
                    onChange={(value) => updateGallery("videoPreview", value)}
                    options={[
                        { value: "poster", label: "Still image" },
                        { value: "autoplay", label: "Muted looping video (local videos)" },
                    ]}
                />
                <SelectControl
                    label="Caption style"
                    value={gallery?.captionStyle || "bar"}
                    onChange={(value) => updateGallery("captionStyle", value)}
                    options={[
                        { value: "bar", label: "Compact" },
                        { value: "overlay", label: "Large overlay" },
                    ]}
                />
                <ToggleControl
                    label="Open image or video on click"
                    checked={gallery?.lightboxEnabled !== false}
                    onChange={(value) => updateGallery("lightboxEnabled", value)}
                />
            </GroupHeader>

            <GroupHeader id="gallery_heading" title="Heading" visible={hasContent([content.title, content.subtitle])} defaultOpen={false}>
                <SelectControl
                    label="Alignment"
                    value={gallery?.headingAlign || "center"}
                    onChange={(value) => updateGallery("headingAlign", value)}
                    options={[
                        { value: "left", label: "Left" },
                        { value: "center", label: "Center" },
                        { value: "right", label: "Right" },
                    ]}
                />
                <ColorControl
                    label="Title color"
                    value={gallery?.titleColor || "#111827"}
                    onChange={(value) => updateGallery("titleColor", value)}
                    defaultColor="#111827"
                />
                <ColorControl
                    label="Description color"
                    value={gallery?.subtitleColor || "#6b7280"}
                    onChange={(value) => updateGallery("subtitleColor", value)}
                    defaultColor="#6b7280"
                />
            </GroupHeader>

            {layout === "carousel" ? (
                <GroupHeader id="gallery_carousel" title="Slider Controls" visible={hasContent(content.items) && layout === 'carousel'} defaultOpen={false}>
                    <div className="grid grid-cols-2 gap-x-3">
                        <ToggleControl
                            label="Show arrows"
                            checked={gallery?.carouselArrows !== false}
                            onChange={(value) => updateGallery("carouselArrows", value)}
                        />
                        <ToggleControl
                            label="Show dots"
                            checked={gallery?.carouselDots !== false}
                            onChange={(value) => updateGallery("carouselDots", value)}
                        />
                        <ToggleControl
                            label="Repeat slides"
                            checked={gallery?.carouselLoop !== false}
                            onChange={(value) => updateGallery("carouselLoop", value)}
                        />
                        <ToggleControl
                            label="Auto-play"
                            checked={gallery?.carouselAutoplay === true}
                            onChange={(value) => updateGallery("carouselAutoplay", value)}
                        />
                    </div>
                    {gallery?.carouselAutoplay === true ? (
                        <>
                            <ToggleControl
                                label="Pause on hover"
                                checked={gallery?.carouselPauseOnHover !== false}
                                onChange={(value) => updateGallery("carouselPauseOnHover", value)}
                            />
                            <SelectControl
                                label="Time between slides"
                                value={String(gallery?.carouselInterval ?? 5000)}
                                onChange={(value) =>
                                    updateGallery("carouselInterval", Number(value))
                                }
                                options={[
                                    { value: "3000", label: "3 seconds" },
                                    { value: "5000", label: "5 seconds" },
                                    { value: "8000", label: "8 seconds" },
                                ]}
                            />
                        </>
                    ) : null}
                    {gallery?.carouselDots !== false ? (
                        <ColorControl
                            label="Active dot color"
                            value={gallery?.accentColor || "#2563eb"}
                            onChange={(value) => updateGallery("accentColor", value)}
                            defaultColor="#2563eb"
                        />
                    ) : null}
                </GroupHeader>
            ) : null}

            <GroupHeader id="gallery_filters" title="Filters & Search" defaultOpen={false}>
                <ToggleControl
                    label="Show category filters"
                    checked={gallery?.showFilters === true}
                    onChange={(value) => updateGallery("showFilters", value)}
                />
                <ToggleControl
                    label="Show search box"
                    checked={gallery?.enableSearch === true}
                    onChange={(value) => updateGallery("enableSearch", value)}
                />
                {gallery?.showFilters === true ? (
                    <ColorControl
                        label="Selected filter color"
                        value={gallery?.accentColor || "#2563eb"}
                        onChange={(value) => updateGallery("accentColor", value)}
                        defaultColor="#2563eb"
                    />
                ) : null}
            </GroupHeader>

            {layout !== "carousel" ? (
                <GroupHeader id="gallery_load_more" title="Load More" visible={hasContent(content.items) && layout !== 'carousel'} defaultOpen={false}>
                    <SelectControl
                        label="Show items"
                        value={gallery?.paginationMode || "none"}
                        onChange={(value) => updateGallery("paginationMode", value)}
                        options={[
                            { value: "none", label: "Show all items" },
                            { value: "loadMore", label: "Show a Load More button" },
                        ]}
                    />
                    {gallery?.paginationMode === "loadMore" ? (
                        <RangeControl
                            label="Items shown each time"
                            value={Number(gallery?.pageSize ?? 8)}
                            min={2}
                            max={30}
                            onChange={(value) => updateGallery("pageSize", value)}
                        />
                    ) : null}
                </GroupHeader>
            ) : null}
        </div>
    );
}
