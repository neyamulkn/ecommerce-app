import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    ChevronDown,
    ChevronUp,
    GripVertical,
    Plus,
    Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

import ColorPickerBox from "@backend/builder/settings/controls/ColorPickerBox";
import SocialImageUpload from "@backend/components/social/SocialImageUpload";
import SocialPlatformSelect from "@backend/components/social/SocialPlatformSelect";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import {
    SOCIAL_PLATFORM_OPTIONS,
    findSocialPlatformByIcon,
    getSocialPlatform,
} from "@backend/lib/socialPlatforms";
import { IconManager } from "@backend/modal/IconManager";

const DEFAULT_PLATFORMS = SOCIAL_PLATFORM_OPTIONS.filter(
    (option) => !["other", "twitter"].includes(option.value)
);

const buildDefaultItem = (index = 0) => {
    const platform = DEFAULT_PLATFORMS[index % DEFAULT_PLATFORMS.length];

    return {
        platform: platform.value,
        iconName: platform.iconName,
        label: platform.label,
        url: "",
        iconColor: platform.color,
        hoverColor: "#e5e7eb",
        hoverIconColor: "#2563eb",
    };
};

export default function SocialLinks({ section, handleContentChange }) {
    const links = useMemo(() => {
        const list = section?.content?.links;
        return Array.isArray(list) ? list : [];
    }, [section]);

    const [openIndex, setOpenIndex] = useState(0);
    const [iconPickerIndex, setIconPickerIndex] = useState(-1);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const updateLink = (index, key, value) => {
        const next = [...links];
        next[index] = { ...next[index], [key]: value };
        handleContentChange("links", next);
    };

    const updatePlatform = (index, platformValue) => {
        const platform = getSocialPlatform(platformValue);
        const next = [...links];
        const current = next[index] || {};

        next[index] = {
            ...current,
            platform: platform.value,
            iconName: platform.iconName,
            label: platform.value === "other" ? "" : platform.label,
            iconColor: platform.color,
            borderColor: platform.color,
            visualType: platform.value === "other" ? "icon" : current.visualType,
        };

        handleContentChange("links", next);
    };

    const removeLink = (index) => {
        const next = [...links];
        next.splice(index, 1);
        handleContentChange("links", next);
        if (openIndex >= next.length) {
            setOpenIndex(Math.max(0, next.length - 1));
        }
    };

    const addLink = () => {
        const next = [...links, buildDefaultItem(links.length)];
        handleContentChange("links", next);
        setOpenIndex(next.length - 1);
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = Number(String(active.id).replace("social-link-", ""));
        const newIndex = Number(String(over.id).replace("social-link-", ""));

        if (Number.isNaN(oldIndex) || Number.isNaN(newIndex)) return;

        const next = arrayMove(links, oldIndex, newIndex);
        handleContentChange("links", next);
        setOpenIndex((prev) => {
            if (prev === oldIndex) return newIndex;
            if (oldIndex < prev && prev <= newIndex) return prev - 1;
            if (newIndex <= prev && prev < oldIndex) return prev + 1;
            return prev;
        });
    };

    return (
        <div className="space-y-3">
            <div className="rounded border border-gray-200 bg-white p-3">
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                >
                    <SortableContext
                        items={links.map((_, index) => `social-link-${index}`)}
                        strategy={verticalListSortingStrategy}
                    >
                        <div className="space-y-3">
                            {links.map((link, index) => {
                                const expanded = openIndex === index;
                                const selectedPlatform = link?.platform
                                    ? getSocialPlatform(link.platform)
                                    : findSocialPlatformByIcon(link?.iconName) ||
                                      getSocialPlatform("other");
                                const availablePlatforms = SOCIAL_PLATFORM_OPTIONS.filter(
                                    (option) =>
                                        option.value !== "twitter" ||
                                        selectedPlatform.value === "twitter"
                                );
                                const isOtherPlatform = selectedPlatform.value === "other";
                                const visualType = ["image", "none"].includes(link?.visualType)
                                    ? link.visualType
                                    : "icon";
                                const headerTitle =
                                    link?.label || selectedPlatform.label || `Item ${index + 1}`;

                                return (
                                    <SortableSocialLinkItem
                                        key={`social-link-${index}`}
                                        id={`social-link-${index}`}
                                    >
                                        {(handleProps) => (
                                            <>
                                                <div className="flex items-center justify-between gap-2 px-3 py-2">
                                                    <button
                                                        type="button"
                                                        className="rounded p-1 text-gray-500 hover:bg-gray-200"
                                                        title="Drag to reorder"
                                                        {...handleProps}
                                                    >
                                                        <GripVertical className="h-4 w-4" />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setOpenIndex(expanded ? -1 : index)
                                                        }
                                                        className="flex flex-1 items-center gap-2 text-left"
                                                    >
                                                        <DynamicIcon
                                                            name={
                                                                link?.iconName ||
                                                                selectedPlatform.iconName
                                                            }
                                                            size={16}
                                                            className="text-gray-500"
                                                        />
                                                        <span className="text-sm font-medium text-gray-700">
                                                            {headerTitle}
                                                        </span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => removeLink(index)}
                                                        className="rounded p-1 text-gray-500 hover:bg-red-100 hover:text-red-600"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setOpenIndex(expanded ? -1 : index)
                                                        }
                                                        className="rounded p-1 text-gray-500 hover:bg-gray-200"
                                                        title="Toggle"
                                                    >
                                                        {expanded ? (
                                                            <ChevronUp className="h-4 w-4" />
                                                        ) : (
                                                            <ChevronDown className="h-4 w-4" />
                                                        )}
                                                    </button>
                                                </div>

                                                {expanded ? (
                                                    <div className="space-y-3 border-t border-gray-200 px-3 py-3 bg-white">
                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">
                                                                Platform
                                                            </label>
                                                            <SocialPlatformSelect
                                                                value={selectedPlatform.value}
                                                                options={availablePlatforms}
                                                                fallbackValue="facebook"
                                                                selectedImage={
                                                                    visualType === "image"
                                                                        ? link?.image || ""
                                                                        : ""
                                                                }
                                                                onChange={(value) =>
                                                                    updatePlatform(index, value)
                                                                }
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">
                                                                Link
                                                            </label>
                                                            <input
                                                                type="url"
                                                                value={link?.url || ""}
                                                                onChange={(e) =>
                                                                    updateLink(
                                                                        index,
                                                                        "url",
                                                                        e.target.value
                                                                    )
                                                                }
                                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                placeholder="https://..."
                                                            />
                                                        </div>

                                                        {isOtherPlatform ? (
                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">
                                                                    Platform Name
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    value={link?.label || ""}
                                                                    onChange={(e) =>
                                                                        updateLink(
                                                                            index,
                                                                            "label",
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                    placeholder="Custom platform"
                                                                />
                                                            </div>
                                                        ) : null}

                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">
                                                                Icon or Image
                                                            </label>
                                                            <select
                                                                value={visualType}
                                                                onChange={(e) =>
                                                                    updateLink(
                                                                        index,
                                                                        "visualType",
                                                                        e.target.value
                                                                    )
                                                                }
                                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                            >
                                                                <option value="icon">Icon</option>
                                                                <option value="image">Image</option>
                                                                <option value="none">None</option>
                                                            </select>
                                                        </div>

                                                        {isOtherPlatform &&
                                                        visualType === "icon" ? (
                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">
                                                                    Icon
                                                                </label>
                                                                <div className="flex items-center justify-between rounded border border-gray-300 bg-white px-3 py-2">
                                                                    <div className="flex items-center gap-2">
                                                                        <DynamicIcon
                                                                            name={
                                                                                link?.iconName ||
                                                                                "Globe"
                                                                            }
                                                                            size={18}
                                                                        />
                                                                        <span className="text-sm text-gray-700">
                                                                            {link?.iconName ||
                                                                                "Globe"}
                                                                        </span>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setIconPickerIndex(
                                                                                index
                                                                            )
                                                                        }
                                                                        className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                                                                    >
                                                                        Choose Icon
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ) : null}

                                                        {visualType === "image" ? (
                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">
                                                                    Image
                                                                </label>
                                                                <SocialImageUpload
                                                                    value={link?.image || ""}
                                                                    label={
                                                                        link?.label || "Social link"
                                                                    }
                                                                    onChange={(image) =>
                                                                        updateLink(
                                                                            index,
                                                                            "image",
                                                                            image
                                                                        )
                                                                    }
                                                                />
                                                            </div>
                                                        ) : null}

                                                        <div className="grid grid-cols-1 gap-2">
                                                            {isOtherPlatform ? (
                                                                <div className="flex items-center justify-between rounded border border-gray-200 px-2 py-1.5">
                                                                    <span className="text-xs text-gray-700">
                                                                        Border Color
                                                                    </span>
                                                                    <ColorPickerBox
                                                                        value={
                                                                            link?.borderColor ||
                                                                            link?.iconColor ||
                                                                            selectedPlatform.color
                                                                        }
                                                                        onChange={(val) =>
                                                                            updateLink(
                                                                                index,
                                                                                "borderColor",
                                                                                val ||
                                                                                    selectedPlatform.color
                                                                            )
                                                                        }
                                                                        defaultColor={
                                                                            selectedPlatform.color
                                                                        }
                                                                    />
                                                                </div>
                                                            ) : null}

                                                            {visualType === "icon" ? (
                                                                <div className="flex items-center justify-between rounded border border-gray-200 px-2 py-1.5">
                                                                    <span className="text-xs text-gray-700">
                                                                        Icon Color
                                                                    </span>
                                                                    <ColorPickerBox
                                                                        value={
                                                                            link?.iconColor ||
                                                                            "#111111"
                                                                        }
                                                                        onChange={(val) =>
                                                                            updateLink(
                                                                                index,
                                                                                "iconColor",
                                                                                val || "#111111"
                                                                            )
                                                                        }
                                                                        defaultColor="#111111"
                                                                    />
                                                                </div>
                                                            ) : null}

                                                            <div className="flex items-center justify-between rounded border border-gray-200 px-2 py-1.5">
                                                                <span className="text-xs text-gray-700">
                                                                    Hover Color
                                                                </span>
                                                                <ColorPickerBox
                                                                    value={
                                                                        link?.hoverColor ||
                                                                        "#e5e7eb"
                                                                    }
                                                                    onChange={(val) =>
                                                                        updateLink(
                                                                            index,
                                                                            "hoverColor",
                                                                            val || "#e5e7eb"
                                                                        )
                                                                    }
                                                                    defaultColor="#e5e7eb"
                                                                />
                                                            </div>

                                                            {visualType === "icon" ? (
                                                                <div className="flex items-center justify-between rounded border border-gray-200 px-2 py-1.5">
                                                                    <span className="text-xs text-gray-700">
                                                                        Hover Icon Color
                                                                    </span>
                                                                    <ColorPickerBox
                                                                        value={
                                                                            link?.hoverIconColor ||
                                                                            "#2563eb"
                                                                        }
                                                                        onChange={(val) =>
                                                                            updateLink(
                                                                                index,
                                                                                "hoverIconColor",
                                                                                val || "#2563eb"
                                                                            )
                                                                        }
                                                                        defaultColor="#2563eb"
                                                                    />
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                ) : null}
                                            </>
                                        )}
                                    </SortableSocialLinkItem>
                                );
                            })}
                        </div>
                    </SortableContext>
                </DndContext>

                <button
                    type="button"
                    onClick={addLink}
                    className="flex w-full items-center justify-center gap-2 rounded border mt-5 border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                    <Plus className="h-4 w-4" />
                    Add Item
                </button>
            </div>

            <IconManager
                isOpen={iconPickerIndex >= 0}
                onClose={() => setIconPickerIndex(-1)}
                onSelect={(iconName) => {
                    if (iconPickerIndex < 0) return;

                    updateLink(iconPickerIndex, "iconName", iconName || "Globe");
                    setIconPickerIndex(-1);
                }}
                selectedIconName={links[iconPickerIndex]?.iconName || "Globe"}
            />
        </div>
    );
}

function SortableSocialLinkItem({ id, children }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id,
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.85 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`rounded border bg-gray-50 ${isDragging ? "border-blue-400" : "border-gray-200"}`}
        >
            {children({ ...attributes, ...listeners })}
        </div>
    );
}
