import ImageIconControl from '../controls/ImageIconControl';

export default function Button({ section, handleContentChange }) {
    const content = section?.content || {};
    const media = content.media ?? (content.iconName
        ? { imageSource: 'icon', image: content.iconName }
        : { imageSource: 'none', image: '' });
    const hasMedia = media.imageSource !== 'none' && Boolean(media.image);
    const update = (key, value) => handleContentChange(key, value);
    const inputClass = 'w-full rounded border border-gray-300 px-3 py-2 text-sm';

    return (
        <div className="space-y-3">
            <div>
                <label className="mb-1 block text-xs text-gray-600">Button Text</label>
                <input type="text" value={content.text ?? ''} onChange={(event) => update('text', event.target.value)} className={inputClass} />
            </div>
            <div>
                <label className="mb-1 block text-xs text-gray-600">Button Link</label>
                <input type="url" value={content.url || '#'} onChange={(event) => update('url', event.target.value)} className={inputClass} />
            </div>
            <div>
                <label className="mb-1 block text-xs text-gray-600">Target</label>
                <select value={content.target === '_blank' ? '_blank' : '_self'} onChange={(event) => update('target', event.target.value)} className={inputClass}>
                    <option value="_self">Same Tab</option>
                    <option value="_blank">New Tab</option>
                </select>
            </div>
            <ImageIconControl value={media} onChange={(value) => update('media', value)} />
            {hasMedia ? (
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Image / Icon Position</label>
                    <select value={content.iconPosition === 'left' ? 'left' : 'right'} onChange={(event) => update('iconPosition', event.target.value)} className={inputClass}>
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                    </select>
                </div>
            ) : null}
        </div>
    );
}
