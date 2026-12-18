import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from "lucide-react";

import GroupHeader from "@backend/builder/settings/controls/GroupHeader";
import RangeControl from "@backend/builder/settings/controls/RangeControl";
import { useBuilderDevice } from "@backend/contexts/BuilderContext";

const inputClass = "w-full rounded border border-gray-200 px-3 py-2 text-sm";
const columnDefaults = { desktop: 4, tablet: 2, mobile: 1 };
const gapDefaults = { desktop: 20, tablet: 16, mobile: 12 };

export default function CollectionStyleSettings({ settings = {}, onChange, contentOptions = [] }) {
    const { deviceType } = useBuilderDevice();
    const device = ["desktop", "tablet", "mobile"].includes(deviceType) ? deviceType : "desktop";
    const DeviceIcon =
        device === "mobile"
            ? MonitorSmartphone
            : device === "tablet"
              ? TabletSmartphoneIcon
              : Monitor;
    const columns = settings.columnsByDevice || columnDefaults;
    const gaps = settings.cardGapByDevice || gapDefaults;
    const padding = settings.sectionPaddingByDevice || {};
    const devicePadding = padding[device] || {};
    const defaultPadding = device === "desktop" ? 56 : device === "tablet" ? 48 : 40;

    return (
        <>
            <GroupHeader title="Section Layout">
                <label className="mb-3 block">
                    <span className="mb-1 block text-xs font-semibold text-gray-600">
                        Display mode
                    </span>
                    <select
                        className={inputClass}
                        value={settings.displayMode === "grid" ? "grid" : "carousel"}
                        onChange={(event) => onChange("displayMode", event.target.value)}
                    >
                        <option value="carousel">Carousel</option>
                        <option value="grid">Grid</option>
                    </select>
                </label>
                <label className="mb-3 block">
                    <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-gray-600">
                        Visible items <DeviceIcon className="size-3.5 text-blue-400" />
                    </span>
                    <input
                        type="number"
                        min="1"
                        max={device === "desktop" ? 6 : device === "tablet" ? 4 : 2}
                        className={inputClass}
                        value={Number(columns[device] ?? columnDefaults[device])}
                        onChange={(event) =>
                            onChange("columnsByDevice", {
                                ...columns,
                                [device]: Number(event.target.value),
                            })
                        }
                    />
                    <small className="mt-1 block text-[11px] text-gray-400">
                        Uses the device selected in the builder toolbar.
                    </small>
                </label>
                <RangeControl
                    label={`Card Gap (${device})`}
                    value={Number(gaps[device] ?? gapDefaults[device])}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(value) => onChange("cardGapByDevice", { ...gaps, [device]: value })}
                />
                {settings.displayMode !== "grid" ? (
                    <label className="mb-3 flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={settings.showSliderArrows !== false}
                            onChange={(event) => onChange("showSliderArrows", event.target.checked)}
                        />
                        Show carousel arrows
                    </label>
                ) : null}
                <label className="mb-3 block">
                    <span className="mb-1 block text-xs font-semibold text-gray-600">
                        Heading alignment
                    </span>
                    <select
                        className={inputClass}
                        value={settings.headingAlignment || "center"}
                        onChange={(event) => onChange("headingAlignment", event.target.value)}
                    >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                    </select>
                </label>
            </GroupHeader>
            <GroupHeader title={`Section Spacing (${device})`}>
                <RangeControl
                    label="Top Space"
                    value={Number(devicePadding.top ?? defaultPadding)}
                    min={0}
                    max={140}
                    suffix="px"
                    onChange={(value) =>
                        onChange("sectionPaddingByDevice", {
                            ...padding,
                            [device]: { ...devicePadding, top: value },
                        })
                    }
                />
                <RangeControl
                    label="Bottom Space"
                    value={Number(devicePadding.bottom ?? defaultPadding)}
                    min={0}
                    max={140}
                    suffix="px"
                    onChange={(value) =>
                        onChange("sectionPaddingByDevice", {
                            ...padding,
                            [device]: { ...devicePadding, bottom: value },
                        })
                    }
                />
            </GroupHeader>
            {contentOptions.length ? (
                <GroupHeader title="Card Content">
                    {contentOptions.map((option) => (
                        <label
                            className="mb-2 flex items-center gap-2 text-sm text-gray-700"
                            key={option.key}
                        >
                            <input
                                type="checkbox"
                                checked={(settings[option.key] ?? option.defaultValue) !== false}
                                onChange={(event) => onChange(option.key, event.target.checked)}
                            />
                            {option.label}
                        </label>
                    ))}
                </GroupHeader>
            ) : null}
        </>
    );
}
