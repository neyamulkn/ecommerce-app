import { ImagePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { VideoSource, VideoUpload } from '@backend/components/media/video/VideoField';
import MediaManagerModal from '@backend/modal/media/MediaManagerModal';

const isSupportedLink = (value) => {
    const link = String(value || '').trim();
    return !link || /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(link);
};

function LinkField({ label, value, newTab, onValueChange, onNewTabChange }) {
    const valid = isSupportedLink(value);

    return (
        <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">{label}</label>
            <input
                type="text"
                value={value}
                onChange={(event) => onValueChange(event.target.value)}
                placeholder="/page or https://example.com"
                aria-invalid={!valid}
                className={`w-full rounded border px-2 py-1.5 text-xs ${valid ? 'border-slate-300' : 'border-red-400 bg-red-50'}`}
            />
            {!valid ? <p className="mt-1 text-[10px] text-red-600">Use #, /path, http(s), mailto, or tel links.</p> : null}
            <label className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-600">
                <input
                    type="checkbox"
                    checked={newTab === true}
                    onChange={(event) => onNewTabChange(event.target.checked)}
                />
                Open in new tab
            </label>
        </div>
    );
}

export default function Banner({ section, handleContentChange }) {
    const content = section?.content || {};
    const [isMediaManagerOpen, setIsMediaManagerOpen] = useState(false);
    const mediaSource = String(content?.mediaSource || 'none');
    const image = String(content?.image || '');

    return (
        <div className="space-y-3">
            <div>
                <label className="mb-1 block text-xs text-slate-600">Eyebrow</label>
                <input
                    type="text"
                    value={String(content?.eyebrow || '')}
                    onChange={(event) => handleContentChange('eyebrow', event.target.value)}
                    placeholder="Optional short label"
                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
                />
            </div>

            <div>
                <div className="mb-1 flex items-center justify-between gap-3">
                    <label className="text-xs text-slate-600">Title</label>
                    <label className="flex items-center gap-1.5">
                        <span className="text-[10px] font-medium text-slate-500">Heading Level</span>
                        <select
                            value={String(content?.headingTag || 'h1')}
                            onChange={(event) => handleContentChange('headingTag', event.target.value)}
                            className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                        >
                            <option value="h1">H1</option>
                            <option value="h2">H2</option>
                            <option value="h3">H3</option>
                        </select>
                    </label>
                </div>
                <textarea
                    rows={2}
                    value={String(content?.title || '')}
                    onChange={(event) => handleContentChange('title', event.target.value)}
                    placeholder="Clear, outcome-focused headline"
                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
                />
            </div>

            <div>
                <label className="mb-1 block text-xs text-slate-600">Description</label>
                <textarea
                    rows={3}
                    value={String(content?.subtitle || '')}
                    onChange={(event) => handleContentChange('subtitle', event.target.value)}
                    placeholder="Add supporting context in one or two short sentences."
                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
                />
            </div>

            <details className="group rounded-lg border border-slate-200 bg-slate-50/70">
                <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700">
                    <span>Action Buttons</span>
                    <span className="text-[10px] font-medium text-slate-500">
                        {[content?.buttonText, content?.secondaryButtonText].filter(Boolean).length} active
                    </span>
                </summary>
                <div className="space-y-3 border-t border-slate-200 bg-white p-3">
                    <section className="rounded-md border border-slate-200 p-2.5">
                        <div className="mb-2 text-[11px] font-semibold text-slate-700">Primary Action</div>
                        <div className="space-y-2">
                            <input
                                type="text"
                                value={String(content?.buttonText || '')}
                                onChange={(event) => handleContentChange('buttonText', event.target.value)}
                                placeholder="Button text"
                                className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                            />
                            <LinkField
                                label="Button Link"
                                value={String(content?.buttonLink || '')}
                                newTab={content?.buttonNewTab}
                                onValueChange={(value) => handleContentChange('buttonLink', value)}
                                onNewTabChange={(value) => handleContentChange('buttonNewTab', value)}
                            />
                        </div>
                    </section>

                    <section className="rounded-md border border-slate-200 p-2.5">
                        <div className="mb-2 text-[11px] font-semibold text-slate-700">Secondary Action</div>
                        <div className="space-y-2">
                            <input
                                type="text"
                                value={String(content?.secondaryButtonText || '')}
                                onChange={(event) => handleContentChange('secondaryButtonText', event.target.value)}
                                placeholder="Button text (optional)"
                                className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                            />
                            <LinkField
                                label="Button Link"
                                value={String(content?.secondaryButtonLink || '')}
                                newTab={content?.secondaryButtonNewTab}
                                onValueChange={(value) => handleContentChange('secondaryButtonLink', value)}
                                onNewTabChange={(value) => handleContentChange('secondaryButtonNewTab', value)}
                            />
                        </div>
                    </section>
                </div>
            </details>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70">
                <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700">
                    <span>Media</span>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-500">
                        {mediaSource === 'upload' ? 'Media Library' : mediaSource}
                    </span>
                </div>
                <div className="space-y-2 border-t border-slate-200 bg-white p-3">
                    <select
                        value={mediaSource}
                        onChange={(event) => {
                            handleContentChange('mediaSource', event.target.value);
                            if (event.target.value === 'video') handleContentChange('mediaPosition', 'background');
                        }}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                    >
                        <option value="none">None</option>
                        <option value="url">Image URL</option>
                        <option value="upload">Media Library</option>
                        <option value="video">Video</option>
                    </select>

                    {mediaSource === 'video' ? (
                        <div className="space-y-3">
                            <label className="block text-xs text-slate-600">Video source</label>
                            <VideoSource value={content.videoSource || 'local'} onChange={(value) => {
                                handleContentChange('videoSource', value);
                                handleContentChange('videoUrl', '');
                            }} />
                            <VideoUpload source={content.videoSource || 'local'} value={content.videoUrl || ''} onChange={(value) => handleContentChange('videoUrl', value)} />
                        </div>
                    ) : null}

                    {mediaSource === 'url' ? (
                        <input
                            type="text"
                            value={image}
                            onChange={(event) => handleContentChange('image', event.target.value)}
                            placeholder="https://example.com/banner.jpg"
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                        />
                    ) : null}

                    {mediaSource === 'upload' ? (
                        image ? (
                            <div className="overflow-hidden rounded-md border border-slate-200">
                                <img src={image} alt="" className="h-32 w-full object-cover" />
                                <div className="flex justify-end gap-2 p-2">
                                    <button
                                        type="button"
                                        onClick={() => setIsMediaManagerOpen(true)}
                                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                                    >
                                        Change
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleContentChange('image', '')}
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
                                onClick={() => setIsMediaManagerOpen(true)}
                                className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-xs text-slate-700"
                            >
                                <ImagePlus className="h-4 w-4" />
                                Select Image
                            </button>
                        )
                    ) : null}

                    {mediaSource !== 'none' ? (
                        <>
                            <div className="grid grid-cols-2 gap-2">
                                {mediaSource !== 'video' ? (
                                <label>
                                    <span className="mb-1 block text-[10px] font-medium text-slate-500">Media Position</span>
                                    <select
                                        value={String(content?.mediaPosition || 'right')}
                                        onChange={(event) => handleContentChange('mediaPosition', event.target.value)}
                                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                                    >
                                        <option value="top">Top</option>
                                        <option value="left">Left</option>
                                        <option value="right">Right</option>
                                        <option value="bottom">Bottom</option>
                                        <option value="background">Background (behind the text)</option>
                                    </select>
                                </label>
                                ) : null}

                                {mediaSource !== 'video' && content.mediaPosition !== 'background' ? (
                                <label>
                                    <span className="mb-1 block text-[10px] font-medium text-slate-500">Media Fit</span>
                                    <select
                                        value={String(content?.imageObjectFit || 'cover')}
                                        onChange={(event) => handleContentChange('imageObjectFit', event.target.value)}
                                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                                    >
                                        <option value="cover">Cover</option>
                                        <option value="contain">Contain</option>
                                        <option value="fill">Fill</option>
                                    </select>
                                </label>
                                ) : null}
                                {mediaSource !== 'video' && content.mediaPosition !== 'background' ? (
                                <label>
                                    <span className="mb-1 block text-[10px] font-medium text-slate-500">Media Height</span>
                                    <input
                                        type="number"
                                        min={180}
                                        max={760}
                                        value={Number(content?.imageHeight || 440)}
                                        onChange={(event) => handleContentChange('imageHeight', Number(event.target.value))}
                                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                                    />
                                </label>
                                ) : null}

                            </div>
                        </>
                    ) : null}
                </div>
            </div>

            <MediaManagerModal
                isOpen={isMediaManagerOpen}
                onClose={() => setIsMediaManagerOpen(false)}
                onSelect={(imageUrl) => {
                    if (!imageUrl) return;
                    handleContentChange('mediaSource', 'upload');
                    handleContentChange('image', imageUrl);
                    setIsMediaManagerOpen(false);
                }}
                multiSelect={false}
                multiUpload={false}
            />
        </div>
    );
}
