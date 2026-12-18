import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import {
    SortableContext,
    arrayMove,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, RefreshCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import InfoAlert from "@/backend/components/alert/InfoAlert";
import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";

import api from "@backend/api/axios";
import SocialImageUpload from "@backend/components/social/SocialImageUpload";
import SocialPlatformSelect from "@backend/components/social/SocialPlatformSelect";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import { SOCIAL_SETTINGS_PLATFORM_OPTIONS, getSocialPlatform } from "@backend/lib/socialPlatforms";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard } from "../components";

const platformOptions = SOCIAL_SETTINGS_PLATFORM_OPTIONS;

let linkSequence = 0;

function createLink(link = {}) {
    linkSequence += 1;
    const visualType = ["image", "none"].includes(link.visual_type) ? link.visual_type : "icon";

    return {
        id: `social-link-${Date.now()}-${linkSequence}`,
        platform: String(link.platform || platformOptions[0].value),
        url: String(link.url || ""),
        visual_type: visualType,
        image: String(link.image || ""),
        label: String(link.label || ""),
    };
}

function isValidUrl(value) {
    if (!value || !value.trim()) return false;

    try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

export default function SocialMedia() {
    const [links, setLinks] = useState([]);
    const [originalPayload, setOriginalPayload] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const { refresh } = useSettingsContext();
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const applySettings = useCallback((settings = {}) => {
        const savedLinks = normalizeSavedLinks(settings);
        const nextLinks = savedLinks.map(createLink);

        setLinks(nextLinks);
        setOriginalPayload(buildSettingsPayload(nextLinks));
    }, []);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get("/settings/social");
            applySettings(response.data?.data || {});
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Failed to load social media settings."
            );
        } finally {
            setLoading(false);
        }
    }, [applySettings]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const linkErrors = useMemo(() => {
        return Object.fromEntries(
            links.map((link) => [
                link.id,
                {
                    url: link.url.trim()
                        ? isValidUrl(link.url)
                            ? ""
                            : "Enter a valid URL with http:// or https://"
                        : "Enter the profile web address",
                    label:
                        link.platform === "other" && !link.label.trim()
                            ? "Enter the custom platform name"
                            : "",
                },
            ])
        );
    }, [links]);

    const hasErrors = useMemo(
        () => Object.values(linkErrors).some((errors) => errors.url || errors.label),
        [linkErrors]
    );
    const usedPlatforms = useMemo(() => new Set(links.map((link) => link.platform)), [links]);
    const canAddLink = links.length < platformOptions.length;

    const updateLink = (id, key, value) => {
        setLinks((previous) =>
            previous.map((link) => (link.id === id ? { ...link, [key]: value } : link))
        );
    };

    const addLink = () => {
        const available = platformOptions.find((option) => !usedPlatforms.has(option.value));

        if (available) {
            setLinks((previous) => [...previous, createLink({ platform: available.value })]);
        }
    };

    const removeLink = (id) => {
        setLinks((previous) => previous.filter((link) => link.id !== id));
    };

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id) return;

        setLinks((previous) => {
            const oldIndex = previous.findIndex((link) => link.id === active.id);
            const newIndex = previous.findIndex((link) => link.id === over.id);

            return oldIndex < 0 || newIndex < 0
                ? previous
                : arrayMove(previous, oldIndex, newIndex);
        });
    };

    const buildPayload = useCallback(() => {
        return buildSettingsPayload(links);
    }, [links]);

    const isDirty = useMemo(() => {
        return originalPayload
            ? JSON.stringify(buildPayload()) !== JSON.stringify(originalPayload)
            : false;
    }, [buildPayload, originalPayload]);

    const handleSave = useCallback(async () => {
        if (!isDirty || hasErrors) return;

        setSaving(true);
        try {
            const payload = buildPayload();
            const response = await api.put("/settings/social", payload);
            applySettings(response.data?.data || payload);
            await refresh?.();
            toastNotify.success(
                response.data?.message || "Social media settings saved successfully."
            );
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Failed to save social media settings."
            );
        } finally {
            setSaving(false);
        }
    }, [applySettings, buildPayload, hasErrors, isDirty, refresh]);

    const handleReset = useCallback(() => {
        applySettings(originalPayload || {});
    }, [applySettings, originalPayload]);

    return (
        <div className="space-y-6">
            <SettingsCard title="Social Profiles" className="overflow-visible">
                <div className="flex items-start justify-between gap-4">
                    <p className="max-w-2xl text-sm text-cGray500">
                        Add only the channels you use. Drag the handle to control their display
                        order.
                    </p>
                    <span className="shrink-0 rounded-full bg-cPrimary50 px-2.5 py-1 text-xs font-semibold text-cPrimary600">
                        {links.length} of {platformOptions.length}
                    </span>
                </div>

                {links.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-cGray200 bg-cGray50 px-5 py-8 text-center">
                        <p className="text-sm font-semibold text-cGray600">
                            No social profiles added
                        </p>
                        <p className="mt-1 text-xs text-cGray400">
                            Add your first channel and enter its public profile URL.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <div className="hidden grid-cols-[40px_minmax(180px,0.7fr)_minmax(260px,1.5fr)_40px] gap-3 px-3 text-xs font-semibold uppercase tracking-[0.06em] text-cGray400 md:grid">
                            <span />
                            <span>Social profile</span>
                            <span>Icon or image</span>
                            <span />
                        </div>
                        <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragEnd={handleDragEnd}
                        >
                            <SortableContext
                                items={links.map((link) => link.id)}
                                strategy={verticalListSortingStrategy}
                            >
                                <div className="space-y-3">
                                    {links.map((link, index) => (
                                        <SortableSocialProfile
                                            key={link.id}
                                            link={link}
                                            index={index}
                                            errors={linkErrors[link.id]}
                                            usedPlatforms={usedPlatforms}
                                            onChange={(key, value) =>
                                                updateLink(link.id, key, value)
                                            }
                                            onRemove={() => removeLink(link.id)}
                                        />
                                    ))}
                                </div>
                            </SortableContext>
                        </DndContext>
                    </div>
                )}

                <button
                    type="button"
                    title="Add another social profile"
                    onClick={addLink}
                    disabled={!canAddLink || loading || saving}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-cPrimary300 bg-cPrimary50/50 px-4 py-3 text-sm font-semibold text-cPrimary600 transition hover:border-cPrimary500 hover:bg-cPrimary50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Plus size={17} />
                    {canAddLink
                        ? links.length === 0
                            ? "Add social profile"
                            : "Add more"
                        : "All available channels added"}
                </button>

                {hasErrors ? (
                    <InfoAlert message="Complete or remove invalid social profile rows before saving." />
                ) : null}
            </SettingsCard>

            <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-start gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                <SecondaryButton
                    label="Reset"
                    leftSvgIcon={<RefreshCcw size={16} />}
                    onClick={handleReset}
                    isDisabled={!isDirty || loading || saving}
                />
                <CommonButton
                    label="Save Changes"
                    loadingText="Saving..."
                    onClick={handleSave}
                    isDisabled={!isDirty || hasErrors || loading}
                    isLoading={saving}
                />
            </div>
        </div>
    );
}

function SortableSocialProfile({ link, index, errors, usedPlatforms, onChange, onRemove }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: link.id,
    });
    const availablePlatforms = platformOptions.filter(
        (option) =>
            option.value === "other" ||
            option.value === link.platform ||
            !usedPlatforms.has(option.value)
    );
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.75 : 1,
        zIndex: isDragging ? 30 : "auto",
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`relative grid grid-cols-[40px_minmax(0,1fr)_40px] gap-3 rounded-xl border bg-white p-3 shadow-sm transition md:grid-cols-[40px_minmax(180px,0.7fr)_minmax(260px,1.5fr)_40px] md:items-start ${
                isDragging ? "border-cPrimary400 shadow-lg" : "border-cGray200"
            }`}
        >
            <button
                type="button"
                title={`Drag ${getPlatform(link.platform).label} to reorder`}
                className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg border border-cGray200 text-cGray400 transition hover:border-cPrimary300 hover:bg-cPrimary50 hover:text-cPrimary600 active:cursor-grabbing"
                {...attributes}
                {...listeners}
            >
                <GripVertical size={18} />
                <span className="sr-only">Item {index + 1}</span>
            </button>

            <div className="min-w-0">
                <SocialPlatformSelect
                    value={link.platform}
                    options={availablePlatforms}
                    variant="settings"
                    selectedImage={link.visual_type === "image" ? link.image : ""}
                    onChange={(value) => onChange("platform", value)}
                />
            </div>

            <div className="col-span-3 flex flex-wrap gap-3 md:col-auto">
                <label className="block w-56 max-w-full">
                    <span className="mb-1 block text-xs font-medium text-cGray500 md:sr-only">
                        Icon or Image
                    </span>
                    <select
                        value={link.visual_type}
                        onChange={(event) => onChange("visual_type", event.target.value)}
                        className="common-input-height w-full rounded-br8 border border-cGray200 bg-white px-3 text-sm text-cGray700 outline-none transition focus:border-cPrimary600"
                    >
                        <option value="icon">Icon</option>
                        <option value="image">Image</option>
                        <option value="none">None</option>
                    </select>
                </label>

                {link.visual_type === "image" ? (
                    <div>
                        <span className="mb-1 block text-xs font-medium text-cGray500 md:sr-only">
                            Image
                        </span>
                        <SocialImageUpload
                            value={link.image}
                            label={getPlatform(link.platform).label}
                            compact
                            onChange={(image) => onChange("image", image)}
                        />
                    </div>
                ) : null}
            </div>

            <button
                type="button"
                title={`Remove ${getPlatform(link.platform).label}`}
                onClick={onRemove}
                className="col-start-3 row-start-1 flex h-10 w-10 items-center justify-center rounded-lg text-cGray400 transition hover:bg-red-50 hover:text-red-600 md:col-auto md:row-auto"
            >
                <Trash2 size={18} />
            </button>

            <div className="col-span-3 grid gap-3 md:col-start-2 md:col-span-2 md:grid-cols-2">
                {link.platform === "other" ? (
                    <label className="block">
                        <span className="mb-1 block text-xs font-medium text-cGray500">
                            Platform Name
                        </span>
                        <input
                            type="text"
                            value={link.label}
                            maxLength={100}
                            onChange={(event) => onChange("label", event.target.value)}
                            placeholder="Custom platform name"
                            className={`common-input-height w-full rounded-br8 border bg-white px-3 text-sm text-cGray700 outline-none transition focus:border-cPrimary600 ${
                                errors.label ? "border-red-500" : "border-cGray200"
                            }`}
                        />
                        {errors.label ? (
                            <p className="mt-1 text-xs text-red-500">{errors.label}</p>
                        ) : null}
                    </label>
                ) : null}

                <label className={`block ${link.platform === "other" ? "" : "md:col-span-2"}`}>
                    <span className="mb-1 block text-xs font-medium text-cGray500">
                        Web Address
                    </span>
                    <input
                        id={`${link.id}-url`}
                        type="url"
                        value={link.url}
                        onChange={(event) => onChange("url", event.target.value)}
                        placeholder="https://"
                        className={`common-input-height w-full rounded-br8 border bg-white px-3 text-sm outline-none transition focus:border-cPrimary600 ${
                            errors.url ? "border-red-500" : "border-cGray200"
                        }`}
                    />
                    {errors.url ? (
                        <p className="mt-1 text-xs text-red-500">{errors.url}</p>
                    ) : null}
                </label>
            </div>
        </div>
    );
}

function getPlatform(value) {
    return getSocialPlatform(value, "website");
}

function normalizeSavedLinks(settings) {
    if (Array.isArray(settings.social_links)) {
        return settings.social_links.filter(
            (link) => getPlatform(link?.platform).value === link?.platform
        );
    }

    const profiles = settings.social_profiles || {};

    return platformOptions
        .map((platform) => ({ platform: platform.value, url: profiles[platform.value] || "" }))
        .filter((link) => link.url);
}

function buildSettingsPayload(links) {
    return {
        social_links: links.map((link) => ({
            platform: link.platform,
            url: String(link.url || "").trim(),
            visual_type: link.visual_type,
            image: String(link.image || ""),
            label: String(link.label || "").trim(),
        })),
    };
}
