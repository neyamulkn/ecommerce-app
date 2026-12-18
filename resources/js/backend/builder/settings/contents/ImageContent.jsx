import MiniTextEditor from "@backend/components/text-editor/MiniTextEditor";

import BuilderImageUploadControl from "../controls/BuilderImageUploadControl";

export default function ImageContent({ section, handleContentChange }) {
    const content = section?.content || {};
    const mediaSource = String(content?.mediaSource || "none");

    return (
        <div className="space-y-3">
            <input
                value={String(content?.eyebrow || "")}
                onChange={(event) => handleContentChange("eyebrow", event.target.value)}
                placeholder="Short label (optional)"
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            />
            <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs text-slate-600">Title</label>
                    <select
                        value={String(content?.headingTag || "h2")}
                        onChange={(event) => handleContentChange("headingTag", event.target.value)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                        <option value="h2">H2</option>
                        <option value="h3">H3</option>
                    </select>
                </div>
                <textarea
                    rows={2}
                    value={String(content?.title || "")}
                    onChange={(event) => handleContentChange("title", event.target.value)}
                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
                />
            </div>
            <div>
                <label className="mb-1 block text-xs text-slate-600">Description</label>
                <MiniTextEditor
                    value={String(content.description || "")}
                    onChange={(value) => handleContentChange("description", value)}
                    placeholder="Describe this section..."
                    semanticHtml
                    resizable
                />
            </div>
            <details className="rounded border border-slate-200">
                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
                    Action Button
                </summary>
                <div className="space-y-2 border-t p-3">
                    <input
                        value={String(content?.buttonText || "")}
                        onChange={(event) => handleContentChange("buttonText", event.target.value)}
                        placeholder="Button text"
                        className="w-full rounded border px-2 py-1.5 text-xs"
                    />
                    <input
                        value={String(content?.buttonLink || "")}
                        onChange={(event) => handleContentChange("buttonLink", event.target.value)}
                        placeholder="/page or https://example.com"
                        className="w-full rounded border px-2 py-1.5 text-xs"
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                        <input
                            type="checkbox"
                            checked={content?.buttonNewTab === true}
                            onChange={(event) =>
                                handleContentChange("buttonNewTab", event.target.checked)
                            }
                        />
                        Open in new tab
                    </label>
                </div>
            </details>
            <div className="rounded border border-slate-200 p-3">
                <label className="mb-2 block text-xs font-semibold text-slate-700">Image</label>
                <select
                    value={mediaSource}
                    onChange={(event) => handleContentChange("mediaSource", event.target.value)}
                    className="mb-3 w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                >
                    <option value="none">None</option>
                    <option value="url">Image URL</option>
                    <option value="upload">Media Library</option>
                </select>
                {mediaSource !== "none" ? (
                    <>
                        <BuilderImageUploadControl
                            value={{ imageSource: mediaSource, image: content?.image || "" }}
                            update={(key, value) =>
                                handleContentChange(
                                    key === "imageSource" ? "mediaSource" : key,
                                    value
                                )
                            }
                            showOverlay={false}
                        />
                        <label className="mt-3 block">
                            <span className="mb-1 block text-xs text-slate-600">
                                Image caption (optional)
                            </span>
                            <input
                                value={content.imageCaption || ""}
                                onChange={(event) =>
                                    handleContentChange("imageCaption", event.target.value)
                                }
                                placeholder="Text below the image"
                                className="w-full rounded border px-2 py-1.5 text-xs"
                            />
                        </label>
                    </>
                ) : null}
            </div>
        </div>
    );
}
