import { useState } from "react";

import DynamicIcon from "@backend/helpers/DynamicIcon";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { toastNotify } from "@backend/utils/toast";

import ColorPickerBox from "./ColorPickerBox";

const BuilderImageUploadControl = ({ value = {}, update, showOverlay = true }) => {
    const [isManagerOpen, setIsManagerOpen] = useState(false);
    const imageUrl = value.image || "";
    const sourceValue = value.imageSource || "url";

    const handleImageSelect = (imageUrl) => {
        if (imageUrl) {
            update?.("image", imageUrl);
            setIsManagerOpen(false);
        }
    };

    const clearSelection = () => {
        update?.("image", null);
        toastNotify.info("Image removed successfully");
    };

    return (
        <>
            <div className="space-y-2">
                <label className="text-xs text-gray-500">Image Source</label>
                <select
                    value={sourceValue}
                    onChange={(event) => update?.("imageSource", event.target.value)}
                    className="w-full rounded border border-gray-300 px-2 py-2 text-xs text-gray-500"
                >
                    <option value="url">URL</option>
                    <option value="upload">Upload File</option>
                </select>

                {sourceValue === "upload" ? (
                    <>
                        <label className="mb-1 block text-xs font-semibold text-gray-500">Image</label>
                        <div className="relative flex min-h-30 flex-col items-center justify-center rounded-lg border border-gray-300 bg-white p-3">
                            {imageUrl ? (
                                <div className="relative h-full w-full">
                                    <div className="group relative z-40 flex cursor-pointer flex-col items-center" onClick={() => setIsManagerOpen(true)}>
                                        <img
                                            src={imageUrl}
                                            alt="Selected"
                                            className="max-h-32 min-h-25 w-full rounded object-cover shadow-md transition-all duration-300 group-hover:brightness-75"
                                        />
                                        <span className="text-xs opacity-0 group-hover:opacity-100">
                                            <DynamicIcon name="PlusCircle" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 transform text-blue-700 shadow-2xl" size={12} />
                                            <span className="absolute bottom-0 left-1/2 w-full -translate-x-1/2 translate-y-1/2 transform bg-black bg-opacity-30 p-1 text-center text-white"> Click image to change </span>
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        title="Remove Image"
                                        onClick={clearSelection}
                                        className="absolute right-0 top-0 z-50 cursor-pointer rounded border bg-white p-1 text-xs text-red-600 transition hover:bg-red-50"
                                    >
                                        <DynamicIcon name="X" size={16} />
                                    </button>
                                </div>
                            ) : (
                                <div className="flex h-full w-full flex-col items-center justify-center">
                                    <div className="mb-2 flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-gray-300 bg-gray-100">
                                        <svg width="32" height="32" fill="none" stroke="#888" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mx-auto" viewBox="0 0 24 24">
                                            <rect x="3" y="3" width="18" height="18" rx="2" />
                                            <path d="M8 17l4-4 4 4" />
                                            <path d="M8 7h.01" />
                                        </svg>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setIsManagerOpen(true)}
                                        className="rounded bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow transition hover:bg-blue-700"
                                    >
                                        + Select or Upload Image
                                    </button>
                                    <span className="mt-2 text-xs text-gray-400">Recommended: 1200x600px</span>
                                </div>
                            )}
                        </div>
                    </>
                ) : null}

                {sourceValue === "url" ? (
                    <>
                        <label className="text-xs text-gray-500">Image URL</label>
                        <input
                            type="text"
                            placeholder="Image URL"
                            value={imageUrl}
                            onChange={(event) => update?.("image", event.target.value)}
                            className="w-full rounded border px-2 py-2 text-xs text-gray-500"
                        />
                    </>
                ) : null}

                {showOverlay ? (
                    <>
                        <div className="mb-3 flex items-center justify-between">
                            <label className="text-xs text-gray-500"> Overlay Color </label>
                            <ColorPickerBox value={value?.overlayColor} onChange={(nextValue) => update?.("overlayColor", nextValue)} />
                        </div>
                        <div className="flex items-center justify-between">
                            <label className="text-xs text-gray-500"> Opacity </label>
                            <input
                                type="number"
                                min="0"
                                max="1"
                                step="0.1"
                                value={value.overlayOpacity || 0}
                                onChange={(event) => update?.("overlayOpacity", parseFloat(event.target.value))}
                                className="mb-2 h-8 w-18 rounded border px-1 text-center"
                            />
                        </div>
                    </>
                ) : null}
            </div>

            <MediaManagerModal
                isOpen={isManagerOpen}
                onClose={() => setIsManagerOpen(false)}
                onSelect={handleImageSelect}
                fileType="image"
                multiUpload={true}
                multiSelect={false}
                paginate="button"
            />
        </>
    );
};

export default BuilderImageUploadControl;
