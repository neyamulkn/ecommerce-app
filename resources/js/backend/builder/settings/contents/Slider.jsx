import { ImagePlus, Monitor, Smartphone, Tablet, Trash2 } from 'lucide-react';
import { useState } from 'react';

import RepeaterControl from '@backend/builder/settings/controls/RepeaterControl';
import { useBuilderDevice } from '@backend/contexts/BuilderContext';
import MediaManagerModal from '@backend/modal/media/MediaManagerModal';

const DEVICE_IMAGE_CONFIG = {
    desktop: {
        key: 'image',
        sourceKey: 'imageSource',
        icon: Monitor,
        recommendation: '1920 × 650 px',
    },
    tablet: {
        key: 'tabletImage',
        sourceKey: 'tabletImageSource',
        icon: Tablet,
        recommendation: '1600 × 900 px (16:9)',
    },
    mobile: {
        key: 'mobileImage',
        sourceKey: 'mobileImageSource',
        icon: Smartphone,
        recommendation: '1200 × 1000 px (6:5)',
    },
};

const createSlide = (index = 0) => ({
    title: `Slide ${index + 1}`,
    description: '',
    imageSource: 'url',
    image: '',
    tabletImageSource: 'url',
    tabletImage: '',
    mobileImageSource: 'url',
    mobileImage: '',
    buttonText: 'Learn More',
    buttonLink: '',
    openInNewTab: false,
});

export default function Slider({ section, handleContentChange }) {
    const { deviceType } = useBuilderDevice();
    const [pickerTarget, setPickerTarget] = useState(null);
    const content = section?.content || {};
    const slides = Array.isArray(content.slides) ? content.slides : [];
    const activeDevice = ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop';
    const imageConfig = DEVICE_IMAGE_CONFIG[activeDevice];
    const DeviceIcon = imageConfig.icon;

    const updateSlides = (nextSlides) => handleContentChange('slides', nextSlides);

    const updateSlide = (index, key, value) => {
        const nextSlides = [...slides];
        nextSlides[index] = { ...nextSlides[index], [key]: value };
        updateSlides(nextSlides);
    };

    return (
        <div className="space-y-3">
            <RepeaterControl
                itemLabel="Slide"
                items={slides}
                onChange={updateSlides}
                createItem={createSlide}
                addLabel="Add Slide"
            >
                {(slide, index) => (
                    <>
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Title</label>
                            <input
                                type="text"
                                value={slide?.title || ''}
                                onChange={(event) => updateSlide(index, 'title', event.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Description</label>
                            <textarea
                                rows={2}
                                value={slide?.description || ''}
                                onChange={(event) => updateSlide(index, 'description', event.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Image Source</label>
                            <select
                                value={slide?.[imageConfig.sourceKey] || 'url'}
                                onChange={(event) => updateSlide(index, imageConfig.sourceKey, event.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            >
                                <option value="url">URL</option>
                                <option value="upload">Upload / Media Library</option>
                            </select>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700">
                                <DeviceIcon className="h-3.5 w-3.5" />
                                Slider Image
                            </span>
                            <span className="text-[10px] text-gray-400">
                                Recommended: {imageConfig.recommendation}
                            </span>
                        </div>

                        {(slide?.[imageConfig.sourceKey] || 'url') === 'url' ? (
                            <div>
                                <label className="mb-1 block text-xs text-gray-600">Image URL</label>
                                <input
                                    type="url"
                                    value={slide?.[imageConfig.key] || ''}
                                    onChange={(event) => updateSlide(index, imageConfig.key, event.target.value)}
                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                    placeholder="https://..."
                                />
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {slide?.[imageConfig.key] ? (
                                    <div className="overflow-hidden rounded border border-gray-200">
                                        <img
                                            src={slide[imageConfig.key]}
                                            alt={`Slide ${index + 1}`}
                                            className="h-28 w-full object-cover"
                                        />
                                        <div className="flex items-center justify-end gap-2 bg-white p-2">
                                            <button
                                                type="button"
                                                onClick={() => setPickerTarget({
                                                    index,
                                                    key: imageConfig.key,
                                                    sourceKey: imageConfig.sourceKey,
                                                })}
                                                className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700"
                                            >
                                                Change
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => updateSlide(index, imageConfig.key, '')}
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
                                        onClick={() => setPickerTarget({
                                            index,
                                            key: imageConfig.key,
                                            sourceKey: imageConfig.sourceKey,
                                        })}
                                        className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-sm text-gray-700"
                                    >
                                        <ImagePlus className="h-4 w-4" />
                                        Select Image
                                    </button>
                                )}
                            </div>
                        )}

                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Button Text</label>
                            <input
                                type="text"
                                value={slide?.buttonText || ''}
                                onChange={(event) => updateSlide(index, 'buttonText', event.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Button Link</label>
                            <input
                                type="url"
                                value={slide?.buttonLink || ''}
                                onChange={(event) => updateSlide(index, 'buttonLink', event.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>

                        <label className="flex items-center gap-2 text-sm text-gray-700">
                            <input
                                type="checkbox"
                                checked={Boolean(slide?.openInNewTab)}
                                onChange={(event) => updateSlide(index, 'openInNewTab', event.target.checked)}
                            />
                            Open button link in new tab
                        </label>
                    </>
                )}
            </RepeaterControl>

            <MediaManagerModal
                isOpen={Boolean(pickerTarget)}
                onClose={() => setPickerTarget(null)}
                onSelect={(imageUrl) => {
                    if (!pickerTarget || !imageUrl) return;

                    const nextSlides = [...slides];
                    nextSlides[pickerTarget.index] = {
                        ...nextSlides[pickerTarget.index],
                        [pickerTarget.key]: imageUrl,
                        [pickerTarget.sourceKey]: 'upload',
                    };
                    updateSlides(nextSlides);
                    setPickerTarget(null);
                }}
                multiSelect={false}
                multiUpload={false}
            />
        </div>
    );
}
