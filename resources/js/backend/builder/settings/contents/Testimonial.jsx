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
    ImagePlus,
    Loader2,
    Plus,
    Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { VideoSource, VideoUpload, extractYouTubeId, extractVimeoId } from '@backend/components/media/video/VideoField';
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { testimonialService } from "@backend/services/testimonialService";

import BuilderImageUploadControl from '../controls/BuilderImageUploadControl';

const createItem = (index = 0) => ({
    quote: `This platform helped us launch faster than ever.`,
    name: `Customer ${index + 1}`,
    role: "Product Manager",
    avatarSource: "url",
    avatar: "",
    rating: 5,
    videoSource: '',
    videoUrl: '',
});

export default function Testimonial({ section, handleContentChange }) {
    const content = section?.content || {};
    const [openIndex, setOpenIndex] = useState(0);
    const [pickerIndex, setPickerIndex] = useState(-1);
    const [savedTestimonials, setSavedTestimonials] = useState([]);
    const [savedLoading, setSavedLoading] = useState(false);
    const [savedError, setSavedError] = useState("");
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
    const sourceMode = content?.sourceMode === "saved" ? "saved" : "manual";
    const savedFilter = ["all", "featured", "selected"].includes(content?.savedFilter)
        ? content.savedFilter
        : "all";
    const selectedIds = Array.isArray(content?.savedTestimonialIds)
        ? content.savedTestimonialIds.map(Number).filter(Number.isInteger)
        : [];

    const testimonials = useMemo(() => {
        const list = content?.testimonials;
        return Array.isArray(list) ? list : [];
    }, [content?.testimonials]);

    const updateItems = (next) => handleContentChange("testimonials", next);

    useEffect(() => {
        if (sourceMode !== "saved") return undefined;

        let active = true;
        setSavedLoading(true);
        setSavedError("");

        testimonialService
            .list({ status: "active", per_page: 100 })
            .then((response) => {
                if (!active) return;
                setSavedTestimonials(response.data?.data?.items || []);
            })
            .catch(() => {
                if (!active) return;
                setSavedTestimonials([]);
                setSavedError("Saved testimonials could not be loaded.");
            })
            .finally(() => {
                if (active) setSavedLoading(false);
            });

        return () => {
            active = false;
        };
    }, [sourceMode]);

    const toggleSavedTestimonial = (id) => {
        const normalizedId = Number(id);
        const next = selectedIds.includes(normalizedId)
            ? selectedIds.filter((itemId) => itemId !== normalizedId)
            : [...selectedIds, normalizedId];

        handleContentChange("savedTestimonialIds", next);
    };

    const updateItem = (index, key, value) => {
        const next = [...testimonials];
        next[index] = { ...next[index], [key]: value };
        updateItems(next);
    };

    const patchItem = (index, patch) => {
        const next = [...testimonials];
        next[index] = { ...next[index], ...patch };
        updateItems(next);
    };

    const addItem = () => {
        const next = [...testimonials, createItem(testimonials.length)];
        updateItems(next);
        setOpenIndex(next.length - 1);
    };

    const removeItem = (index) => {
        const next = [...testimonials];
        next.splice(index, 1);
        updateItems(next);
        if (openIndex >= next.length) setOpenIndex(Math.max(0, next.length - 1));
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = Number(String(active.id).replace("testimonial-item-", ""));
        const newIndex = Number(String(over.id).replace("testimonial-item-", ""));
        if (Number.isNaN(oldIndex) || Number.isNaN(newIndex)) return;

        const next = arrayMove(testimonials, oldIndex, newIndex);
        updateItems(next);
        setOpenIndex((prev) => {
            if (prev === oldIndex) return newIndex;
            if (oldIndex < prev && prev <= newIndex) return prev - 1;
            if (newIndex <= prev && prev < oldIndex) return prev + 1;
            return prev;
        });
    };

    return (
        <div className="space-y-3">
            <section className="rounded-xl border border-blue-100 bg-linear-to-br from-blue-50 to-white p-3 shadow-sm">
                <div className="mb-3">
                    <h3 className="text-xs font-bold text-slate-800">Testimonial Source</h3>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                        Write reviews here or reuse testimonials saved in the admin.
                    </p>
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                    {[
                        { value: "manual", label: "Manual" },
                        { value: "saved", label: "Saved Testimonials" },
                    ].map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => handleContentChange("sourceMode", option.value)}
                            className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${sourceMode === option.value ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>

                {sourceMode === "saved" ? (
                    <div className="mt-3 space-y-3 border-t border-blue-100 pt-3">
                        <label className="block">
                            <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                                Show
                            </span>
                            <select
                                value={savedFilter}
                                onChange={(event) =>
                                    handleContentChange("savedFilter", event.target.value)
                                }
                                className="w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs"
                            >
                                <option value="all">All Active</option>
                                <option value="featured">Featured Only</option>
                                <option value="selected">Choose Testimonials</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                                Maximum Reviews
                            </span>
                            <input
                                type="number"
                                min={1}
                                max={50}
                                value={Number(content?.savedLimit ?? 12)}
                                onChange={(event) =>
                                    handleContentChange(
                                        "savedLimit",
                                        Math.min(50, Math.max(1, Number(event.target.value) || 1))
                                    )
                                }
                                className="w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs"
                            />
                        </label>

                        {savedFilter === "selected" ? (
                            <div className="rounded-lg border border-slate-200 bg-white">
                                <div className="border-b border-slate-100 px-3 py-2 text-[10px] font-semibold text-slate-500">
                                    Select testimonials
                                </div>
                                {savedLoading ? (
                                    <div className="flex items-center justify-center gap-2 px-3 py-5 text-xs text-slate-500">
                                        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                                    </div>
                                ) : savedError ? (
                                    <p className="px-3 py-4 text-xs text-red-600">{savedError}</p>
                                ) : savedTestimonials.length ? (
                                    <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                                        {savedTestimonials.map((item) => (
                                            <label
                                                key={item.id}
                                                className="flex cursor-pointer items-start gap-2 px-3 py-2.5 hover:bg-slate-50"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.includes(Number(item.id))}
                                                    onChange={() => toggleSavedTestimonial(item.id)}
                                                    className="mt-0.5"
                                                />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-xs font-semibold text-slate-700">
                                                        {item.name}
                                                    </span>
                                                    <span className="block truncate text-[10px] text-slate-500">
                                                        {item.testimonial_text}
                                                    </span>
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="px-3 py-4 text-xs text-slate-500">
                                        No active testimonials found. Add one from Testimonials
                                        first.
                                    </p>
                                )}
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </section>

            <div className="space-y-3 rounded border border-gray-200 bg-white p-3">
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Section Label</label>
                    <input
                        type="text"
                        value={content?.eyebrow || ""}
                        onChange={(e) => handleContentChange("eyebrow", e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="Customer stories"
                    />
                </div>

                <div>
                    <label className="mb-1 block text-xs text-gray-600">Title</label>
                    <input
                        type="text"
                        value={content?.title || ""}
                        onChange={(e) => handleContentChange("title", e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                </div>

                <div>
                    <label className="mb-1 block text-xs text-gray-600">Description</label>
                    <textarea
                        rows={2}
                        value={content?.subtitle || ""}
                        onChange={(e) => handleContentChange("subtitle", e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                </div>

                <details className="rounded-lg border border-gray-200 bg-gray-50">
                    <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-gray-700">
                        Rating Summary
                    </summary>
                    <div className="grid gap-3 border-t border-gray-200 bg-white p-3">
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Logo (optional)</label>
                            <BuilderImageUploadControl
                                value={{ image: content.ratingLogo || '', imageSource: content.ratingLogoSource || 'upload' }}
                                update={(key, value) => {
                                    if (key === 'image') handleContentChange('ratingLogo', value || '');
                                    if (key === 'imageSource') handleContentChange('ratingLogoSource', value);
                                }}
                                showOverlay={false}
                            />
                        </div>
                        {String(content.ratingLogo || '').trim() ? <label className="text-xs text-gray-600">
                            Logo description
                            <input value={content.ratingLogoAlt || ''} onChange={(event) => handleContentChange('ratingLogoAlt', event.target.value)}
                                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" placeholder="Tripadvisor" />
                        </label> : null}
                        <div className="grid grid-cols-2 gap-2">
                            <label className="text-xs text-gray-600">
                                Rating
                                <input
                                    type="text"
                                    value={content?.rating || ""}
                                    onChange={(e) => handleContentChange("rating", e.target.value)}
                                    className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                    placeholder="4.9"
                                />
                            </label>
                            <label className="text-xs text-gray-600">
                                Review Count
                                <input
                                    type="text"
                                    value={content?.reviewText || ""}
                                    onChange={(e) =>
                                        handleContentChange("reviewText", e.target.value)
                                    }
                                    className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                    placeholder="275+ reviews"
                                />
                            </label>
                        </div>
                        <label className="text-xs text-gray-600">
                            Review Page Link
                            <input
                                type="url"
                                value={content?.reviewLink || ""}
                                onChange={(e) => handleContentChange("reviewLink", e.target.value)}
                                className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                placeholder="https://..."
                            />
                        </label>
                    </div>
                </details>
            </div>

            {sourceMode === "manual" ? (
                <>
                    <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleDragEnd}
                    >
                        <SortableContext
                            items={testimonials.map((_, index) => `testimonial-item-${index}`)}
                            strategy={verticalListSortingStrategy}
                        >
                            <div className="space-y-3">
                                {testimonials.map((item, index) => {
                                    const expanded = openIndex === index;
                                    const videoSource = item.videoSource || (item.videoUrl ? extractYouTubeId(item.videoUrl) ? 'youtube' : extractVimeoId(item.videoUrl) ? 'vimeo' : 'url' : '');

                                    return (
                                        <SortableTestimonialItem
                                            key={`testimonial-item-${index}`}
                                            id={`testimonial-item-${index}`}
                                        >
                                            {(handleProps) => (
                                                <div className="rounded border border-gray-200 bg-gray-50">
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
                                                            className="flex flex-1 items-center justify-between text-left"
                                                        >
                                                            <span className="text-sm font-medium text-gray-700">
                                                                {item?.name ||
                                                                    `Testimonial ${index + 1}`}
                                                            </span>
                                                            {expanded ? (
                                                                <ChevronUp className="h-4 w-4 text-gray-500" />
                                                            ) : (
                                                                <ChevronDown className="h-4 w-4 text-gray-500" />
                                                            )}
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => removeItem(index)}
                                                            className="rounded p-1 text-gray-500 hover:bg-red-100 hover:text-red-600"
                                                            title="Delete"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </div>

                                                    {expanded ? (
                                                        <div className="space-y-3 border-t border-gray-200 bg-white px-3 py-3">
                                                            <label className="block text-xs text-gray-600">Review title (optional)
                                                                <input value={item.title || ''} placeholder="Great quality and fast delivery" onChange={(event) => updateItem(index, 'title', event.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
                                                            </label>

                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">
                                                                    Quote
                                                                </label>
                                                                <textarea
                                                                    rows={3}
                                                                    value={item?.quote || ""}
                                                                    onChange={(e) =>
                                                                        updateItem(
                                                                            index,
                                                                            "quote",
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                />
                                                            </div>

                                                            <div className="grid grid-cols-2 gap-2">
                                                                <div>
                                                                    <label className="mb-1 block text-xs text-gray-600">
                                                                        Name
                                                                    </label>
                                                                    <input
                                                                        type="text"
                                                                        value={item?.name || ""}
                                                                        onChange={(e) =>
                                                                            updateItem(
                                                                                index,
                                                                                "name",
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="mb-1 block text-xs text-gray-600">
                                                                        Role / Tag
                                                                    </label>
                                                                    <input
                                                                        type="text"
                                                                        value={item?.role || ""}
                                                                        onChange={(e) =>
                                                                            updateItem(
                                                                                index,
                                                                                "role",
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                    />
                                                                </div>
                                                            </div>

                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">
                                                                    Avatar Source
                                                                </label>
                                                                <select
                                                                    value={
                                                                        item?.avatarSource || "url"
                                                                    }
                                                                    onChange={(e) =>
                                                                        updateItem(
                                                                            index,
                                                                            "avatarSource",
                                                                            e.target.value
                                                                        )
                                                                    }
                                                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                >
                                                                    <option value="url">URL</option>
                                                                    <option value="upload">
                                                                        Upload / Media Library
                                                                    </option>
                                                                </select>
                                                            </div>

                                                            {(item?.avatarSource || "url") ===
                                                            "url" ? (
                                                                <div>
                                                                    <label className="mb-1 block text-xs text-gray-600">
                                                                        Avatar URL
                                                                    </label>
                                                                    <input
                                                                        type="url"
                                                                        value={item?.avatar || ""}
                                                                        onChange={(e) =>
                                                                            updateItem(
                                                                                index,
                                                                                "avatar",
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                        placeholder="https://..."
                                                                    />
                                                                </div>
                                                            ) : (
                                                                <div className="space-y-2">
                                                                    <label className="mb-1 block text-xs text-gray-600">
                                                                        Avatar Image
                                                                    </label>

                                                                    {item?.avatar ? (
                                                                        <div className="overflow-hidden rounded border border-gray-200">
                                                                            <img
                                                                                src={item.avatar}
                                                                                alt={`avatar-${index + 1}`}
                                                                                className="h-24 w-full object-cover"
                                                                            />
                                                                            <div className="flex items-center justify-end gap-2 bg-white p-2">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        setPickerIndex(
                                                                                            index
                                                                                        )
                                                                                    }
                                                                                    className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700"
                                                                                >
                                                                                    Change
                                                                                </button>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        updateItem(
                                                                                            index,
                                                                                            "avatar",
                                                                                            ""
                                                                                        )
                                                                                    }
                                                                                    className="rounded border border-red-200 px-2 py-1 text-xs text-red-600"
                                                                                >
                                                                                    <Trash2 className="mr-1 inline h-3.5 w-3.5" />
                                                                                    Remove
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    ) : (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setPickerIndex(
                                                                                    index
                                                                                )
                                                                            }
                                                                            className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-sm text-gray-700"
                                                                        >
                                                                            <ImagePlus className="h-4 w-4" />
                                                                            Select Avatar
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}

                                                            <div className="grid grid-cols-2 gap-2">
                                                                <label className="text-xs text-gray-700">
                                                                    Rating (0-5)
                                                                </label>
                                                                <input
                                                                    type="number"
                                                                    min={0}
                                                                    max={5}
                                                                    value={Number(
                                                                        item?.rating ?? 5
                                                                    )}
                                                                    onChange={(e) =>
                                                                        updateItem(
                                                                            index,
                                                                            "rating",
                                                                            Number(
                                                                                e.target.value || 0
                                                                            )
                                                                        )
                                                                    }
                                                                    className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                                                                />
                                                            </div>
                                                            <div className="space-y-3 rounded border border-gray-200 p-3">
                                                                <label className="block text-xs text-gray-600">Video testimonial (optional)</label>
                                                                <VideoSource value={videoSource} includeEmpty emptyLabel="No video" onChange={(value) => patchItem(index, { videoSource: value, videoUrl: '' })} />
                                                                {videoSource ? <VideoUpload source={videoSource} value={item.videoUrl || ''} onChange={(value) => updateItem(index, 'videoUrl', value)} /> : null}
                                                            </div>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            )}
                                        </SortableTestimonialItem>
                                    );
                                })}
                            </div>
                        </SortableContext>
                    </DndContext>

                    <button
                        type="button"
                        onClick={addItem}
                        className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                        <Plus className="h-4 w-4" />
                        Add Testimonial
                    </button>
                </>
            ) : null}

            <MediaManagerModal
                isOpen={pickerIndex >= 0}
                onClose={() => setPickerIndex(-1)}
                onSelect={(imageUrl) => {
                    if (pickerIndex < 0) return;
                    if (!imageUrl) return;

                    patchItem(pickerIndex, {
                        avatar: imageUrl,
                        avatarSource: "upload",
                    });
                    setPickerIndex(-1);
                }}
                multiSelect={false}
                multiUpload={false}
            />
        </div>
    );
}

function SortableTestimonialItem({ id, children }) {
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
            className={isDragging ? "ring-1 ring-blue-400 rounded" : ""}
        >
            {children({ ...attributes, ...listeners })}
        </div>
    );
}
