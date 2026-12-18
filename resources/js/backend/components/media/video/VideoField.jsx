import { Trash2, UploadCloud } from "lucide-react";
import { useState } from "react";

import { Button } from "@backend/components/ui/button";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";

import { VIDEO_SOURCE_OPTIONS, normalizeVideoSource, extractYouTubeId, isDirectVideoUrl, extractVimeoId } from './videoUtils';

const defaultInputClass = "common-input-text w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-xs outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errorClass = "mt-1 block text-xs text-red-600";

export { VIDEO_SOURCE_OPTIONS, normalizeVideoSource, extractYouTubeId, isDirectVideoUrl, extractVimeoId } from './videoUtils';

const normalizeVideoValue = (incomingValue) => {
    if (incomingValue === null || incomingValue === undefined) return "";
    if (typeof incomingValue === "string" || typeof incomingValue === "number") return String(incomingValue);

    return "";
};

export function VideoSource({
    value = "",
    onChange,
    inputClassName = defaultInputClass,
    includeEmpty = false,
    emptyLabel = "Select Source",
    translate = (label) => label,
}) {
    return (
        <select
            value={normalizeVideoSource(value, includeEmpty ? "" : "youtube")}
            onChange={(event) => onChange?.(normalizeVideoSource(event.target.value, includeEmpty ? "" : "youtube"))}
            className={inputClassName}
        >
            {includeEmpty ? <option value="">{translate(emptyLabel)}</option> : null}
            {VIDEO_SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{translate(option.label)}</option>
            ))}
        </select>
    );
}

export function VideoUpload({
    source = "",
    value = "",
    error = "",
    name = "video_url",
    inputClassName = defaultInputClass,
    onChange,
    MediaPicker = MediaManagerModal,
}) {
    const [videoModalOpen, setVideoModalOpen] = useState(false);
    const normalizedValue = normalizeVideoValue(value);
    const videoUrl = normalizedValue.trim();
    const youtubeId = source === "youtube" ? extractYouTubeId(videoUrl) : "";
    const vimeoId = source === "vimeo" ? extractVimeoId(videoUrl) : "";
    const canPreview = source === "youtube" ? Boolean(youtubeId) : source === "vimeo" ? Boolean(vimeoId) : source === "local" || isDirectVideoUrl(videoUrl);
    const isLocal = source === "local";
    const hasSource = Boolean(source);

    const selectLocalVideo = (videoUrl) => {
        if (videoUrl) {
            onChange?.(typeof videoUrl === "string" ? videoUrl : videoUrl.url || "");
        }
    };

    return (
        <div className="space-y-4">
            {hasSource && !isLocal ? (
                <div>
                    <label className="mb-1.5 block text-fs14 font-medium text-cMainBlack dark:text-white">
                        {source === "youtube" ? "YouTube URL or ID" : source === "vimeo" ? "Vimeo URL or ID" : "Video URL"}
                    </label>
                    <input
                        name={name}
                        type="text"
                        className={inputClassName}
                        value={normalizedValue}
                        onChange={(event) => onChange?.(event.target.value)}
                        placeholder={source === "youtube" ? "https://youtube.com/watch?v=..." : source === "vimeo" ? "https://vimeo.com/123456789" : "https://example.com/video.mp4"}
                    />
                    {error ? <span className={errorClass}>{error}</span> : null}
                </div>
            ) : null}

            {isLocal && !videoUrl ? (
                <>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setVideoModalOpen(true)}
                        className="flex h-auto min-h-20 w-full cursor-pointer items-center justify-center gap-2 rounded-[5px] border-dashed border-cGray200 bg-cGray50 text-sm text-cTextLightGray hover:bg-cGray100 dark:border-cDarkCharcoal dark:bg-cDarkView"
                    >
                        <UploadCloud size={16} />
                        Upload Local Video
                    </Button>
                    {error ? <span className={errorClass}>{error}</span> : null}
                </>
            ) : videoUrl ? (
                <div className="overflow-hidden rounded-[5px] border border-cGray200 bg-cGray50 dark:border-cDarkCharcoal dark:bg-cDarkView">
                    {canPreview ? (
                        source === "youtube" ? (
                            <iframe
                                title="Video preview"
                                src={`https://www.youtube.com/embed/${youtubeId}`}
                                className="aspect-video w-full bg-black"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowFullScreen
                            />
                        ) : source === "vimeo" ? (
                            <iframe
                                title="Video preview"
                                src={`https://player.vimeo.com/video/${vimeoId}`}
                                className="aspect-video w-full bg-black"
                                allow="autoplay; fullscreen; picture-in-picture"
                                allowFullScreen
                            />
                        ) : (
                            <video src={videoUrl} controls className="aspect-video w-full bg-black object-contain" />
                        )
                    ) : (
                        <div className={`flex aspect-video items-center justify-center px-4 text-center text-sm ${source === "youtube" || source === "vimeo" ? "text-red-600" : "text-cTextLightGray"}`}>
                            {source === "youtube" ? "Invalid YouTube URL or ID" : source === "vimeo" ? "Invalid Vimeo URL or ID" : "Add a valid video URL to preview the video."}
                        </div>
                    )}
                    {isLocal ? (
                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-cGray200 bg-white p-2 dark:border-cDarkCharcoal dark:bg-cDarkView">
                            <Button type="button" variant="outline" onClick={() => setVideoModalOpen(true)} className="h-10 gap-2">
                                <UploadCloud size={15} />
                                Change
                            </Button>
                            <Button type="button" variant="outline" onClick={() => onChange?.("")} className="h-10 gap-2 text-red-600 hover:text-red-700">
                                <Trash2 size={15} />
                                Remove
                            </Button>
                        </div>
                    ) : null}
                </div>
            ) : null}

            {isLocal && videoUrl && error ? <span className={errorClass}>{error}</span> : null}

            <MediaPicker
                isOpen={videoModalOpen}
                onClose={() => setVideoModalOpen(false)}
                onSelect={selectLocalVideo}
                fileType="video"
                multiSelect={false}
                multiUpload={true}
            />
        </div>
    );
}
