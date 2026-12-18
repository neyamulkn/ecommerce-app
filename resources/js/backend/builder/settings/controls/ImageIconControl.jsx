import { ImagePlus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";

import DynamicIcon from "@backend/helpers/DynamicIcon";
import { IconManager } from "@backend/modal/IconManager";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";

/** Shared Image / Icon Type editor for Cards, Marquee and other content widgets. */
export default function ImageIconControl({ value = {}, onChange, onEditStyle }) {
    const [imagePickerOpen, setImagePickerOpen] = useState(false);
    const [iconPickerOpen, setIconPickerOpen] = useState(false);
    const source = value.imageSource || "url";
    const image = String(value.image || "").trim();
    const update = (next) => onChange({ ...value, ...next });

    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70">
            <div className="flex items-center justify-between px-2.5 py-2 text-xs font-semibold text-slate-700">
                <span>
                    {source === "icon" ? "Icon" : source === "none" ? "Image & Icon" : "Image"}
                </span>
                <span className="flex items-center gap-2">
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-500">
                        {source === "upload" ? "Image Library" : source}
                    </span>
                    {source !== "none" && onEditStyle ? (
                        <button
                            type="button"
                            title="Change media placement, alignment and size"
                            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-1.5 py-1 text-[10px] text-blue-700"
                            onClick={onEditStyle}
                        >
                            <SlidersHorizontal className="h-3 w-3" />
                            Style
                        </button>
                    ) : null}
                </span>
            </div>
            <div className="space-y-2 border-t border-slate-200 bg-white p-2.5">
                <label className="block text-xs text-gray-600">Image / Icon Type</label>
                <select
                    aria-label="Image / Icon Type"
                    value={source}
                    onChange={(event) => {
                        const nextSource = event.target.value;
                        update({
                            imageSource: nextSource,
                            image: (source === "icon") !== (nextSource === "icon") ? "" : image,
                        });
                    }}
                    className="w-full rounded border border-gray-300 px-2 py-1.5 text-xs"
                >
                    <option value="none">None</option>
                    <option value="icon">Icon</option>
                    <option value="url">Image URL</option>
                    <option value="upload">Image Library</option>
                </select>
                {source === "url" ? (
                    <input
                        aria-label="Image URL"
                        placeholder="Image URL"
                        value={image}
                        onChange={(event) => update({ image: event.target.value })}
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-xs"
                    />
                ) : null}
                {source === "icon" ? (
                    <div className="flex items-center justify-between gap-2 rounded border p-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded border bg-gray-50">
                            {image ? <DynamicIcon name={image} size={20} /> : null}
                        </div>
                        <button
                            type="button"
                            className="rounded border px-2 py-1 text-xs"
                            onClick={() => setIconPickerOpen(true)}
                        >
                            Choose Icon
                        </button>
                        <button
                            type="button"
                            title="Clear icon"
                            className="rounded border border-red-200 px-2 py-1 text-xs text-red-600"
                            onClick={() => update({ image: "" })}
                        >
                            <Trash2 className="mr-1 inline h-3.5 w-3.5" />
                            Clear
                        </button>
                    </div>
                ) : null}
                {source === "upload" ? (
                    <div className="space-y-2">
                        {image ? (
                            <img
                                src={image}
                                alt="Selected image"
                                className="max-h-36 w-full rounded border object-contain"
                            />
                        ) : null}
                        <div className="flex gap-2">
                            <button
                                type="button"
                                className="flex items-center gap-1 rounded border px-3 py-2 text-xs"
                                onClick={() => setImagePickerOpen(true)}
                            >
                                <ImagePlus size={16} />
                                {image ? "Change Image" : "Select Image"}
                            </button>
                            {image ? (
                                <button
                                    type="button"
                                    title="Remove image"
                                    className="rounded border px-2 text-xs text-red-600"
                                    onClick={() => update({ image: "" })}
                                >
                                    Remove
                                </button>
                            ) : null}
                        </div>
                    </div>
                ) : null}
            </div>
            {imagePickerOpen ? (
                <MediaManagerModal
                    isOpen
                    onClose={() => setImagePickerOpen(false)}
                    onSelect={(url) => {
                        if (url) update({ imageSource: "upload", image: url });
                        setImagePickerOpen(false);
                    }}
                    fileType="image"
                    multiSelect={false}
                    multiUpload={false}
                />
            ) : null}
            {iconPickerOpen ? (
                <IconManager
                    isOpen
                    onClose={() => setIconPickerOpen(false)}
                    selectedIconName={image}
                    onSelect={(name) => {
                        update({ imageSource: "icon", image: name || "" });
                        setIconPickerOpen(false);
                    }}
                />
            ) : null}
        </div>
    );
}
