import ImagePickerControl from '@backend/components/media/image/ImagePickerControl';
import { normalizeVideoSource, VideoSource, VideoUpload } from '@backend/components/media/video/VideoField';

import GroupHeader from '../controls/GroupHeader';

const inputClassName = 'w-full rounded border border-gray-300 px-3 py-2 text-sm';

export default function Video({ section, handleContentChange }) {
    const content = section?.content || {};
    const sourceType = normalizeVideoSource(content?.sourceType, 'youtube');

    const updateSourceType = (source) => {
        handleContentChange('sourceType', normalizeVideoSource(source, 'youtube'));
        handleContentChange('url', '');
    };

    return (
        <>
            <GroupHeader title="Video Source">
                <div className="mb-3">
                    <label className="mb-1 block text-xs font-semibold text-gray-600">Source type</label>
                    <VideoSource value={sourceType} onChange={updateSourceType} inputClassName={inputClassName} />
                </div>
                <VideoUpload source={sourceType} value={content?.url || ''} onChange={(value) => handleContentChange('url', value)} inputClassName={inputClassName} />
            </GroupHeader>

            <GroupHeader title="Display">
                <Field label="Video display">
                    <select className={inputClassName} value={content.displayMode || 'player'} onChange={(event) => handleContentChange('displayMode', event.target.value)}>
                        <option value="player">Embedded player</option>
                        <option value="thumbnail">Thumbnail with play button</option>
                    </select>
                </Field>

                {content.displayMode === 'thumbnail' ? <>
                    {sourceType === 'youtube' && !content.thumbnail ? <Toggle label="Use automatic YouTube thumbnail" checked={content?.autoThumbnail !== false} onChange={(value) => handleContentChange('autoThumbnail', value)} /> : null}
                    <ImagePickerControl label="Custom thumbnail" value={content.thumbnail || ''} onChange={(value) => handleContentChange('thumbnail', value)} uploadText="Choose Thumbnail" mode="media-manager" previewClassName="h-32" />
                    {content.thumbnail ? <Field label="Thumbnail alt text"><input className={inputClassName} value={content.thumbnailAlt || ''} onChange={(event) => handleContentChange('thumbnailAlt', event.target.value)} /></Field> : null}
                    <Field label="When play is clicked">
                        <select className={inputClassName} value={content.playbackMode || 'modal'} onChange={(event) => handleContentChange('playbackMode', event.target.value)}>
                            <option value="modal">Open video popup</option>
                            <option value="inline">Play inside thumbnail</option>
                        </select>
                    </Field>
                </> : null}
            </GroupHeader>

            <GroupHeader title="Playback">
                <Toggle label="Show controls" checked={content?.controls !== false} onChange={(value) => handleContentChange('controls', value)} />
                {content.displayMode !== 'thumbnail' ? <Toggle label="Autoplay" checked={Boolean(content?.autoplay)} onChange={(value) => handleContentChange('autoplay', value)} /> : null}
                <Toggle label="Muted" checked={Boolean(content?.muted)} onChange={(value) => handleContentChange('muted', value)} />
                <Toggle label="Loop" checked={Boolean(content?.loop)} onChange={(value) => handleContentChange('loop', value)} />
            </GroupHeader>
        </>
    );
}

function Field({ label, children }) {
    return <label className="mb-3 block"><span className="mb-1 block text-xs font-semibold text-gray-600">{label}</span>{children}</label>;
}

function Toggle({ label, checked, onChange }) {
    return <label className="mb-2 flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}</label>;
}
