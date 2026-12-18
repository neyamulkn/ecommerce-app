export default function Map({ section, handleContentChange }) {
    const content = section?.content || {};
    const mapMode = content?.mapMode || 'address';

    return (
        <div className="space-y-3">
            <div>
                <label className="mb-1 block text-xs text-gray-600">Map Source</label>
                <select
                    value={mapMode}
                    onChange={(e) => handleContentChange('mapMode', e.target.value)}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                >
                    <option value="address">Location / Address Search</option>
                    <option value="embed">Embed URL</option>
                </select>
            </div>

            {mapMode === 'embed' ? (
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Google Maps Embed URL</label>
                    <textarea
                        rows={4}
                        value={content?.embedUrl || ''}
                        onChange={(e) => handleContentChange('embedUrl', e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="https://www.google.com/maps/embed?..."
                    />
                </div>
            ) : (
                <>
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Location / Address</label>
                        <input
                            type="text"
                            value={content?.query || ''}
                            onChange={(e) => handleContentChange('query', e.target.value)}
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            placeholder="Dhaka, Bangladesh"
                        />
                    </div>



                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Map Type</label>
                        <select
                            value={content?.mapType || 'roadmap'}
                            onChange={(e) => handleContentChange('mapType', e.target.value)}
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        >
                            <option value="roadmap">Roadmap</option>
                            <option value="satellite">Satellite</option>
                            <option value="terrain">Terrain</option>
                            <option value="hybrid">Hybrid</option>
                        </select>
                    </div>
                    <div>
                        <div className="mb-1 flex items-center justify-between text-xs text-gray-600">
                            <label>Zoom</label>
                            <span>{Number(content?.zoom || 13)}</span>
                        </div>
                        <input
                            type="range"
                            min={1}
                            max={20}
                            step={1}
                            value={Number(content?.zoom || 13)}
                            onChange={(e) => handleContentChange('zoom', Number(e.target.value || 13))}
                            className="w-full"
                        />
                    </div>
                </>
            )}

            <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                    type="checkbox"
                    checked={content?.allowFullScreen !== false}
                    onChange={(e) => handleContentChange('allowFullScreen', e.target.checked)}
                />
                Allow Full Screen
            </label>
        </div>
    );
}
