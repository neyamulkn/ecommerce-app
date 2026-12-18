import ToggleControl from '../controls/ToggleControl';

export default function LanguageSwitcher({ section, handleContentChange }) {
    const content = section?.content || {};

    return (
        <div className="space-y-3">
            <div>
                <label className="mb-1 block text-xs text-gray-600">Language Label</label>
                <select
                    value={content.display || 'code'}
                    onChange={(event) => handleContentChange('display', event.target.value)}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                >
                    <option value="code">Short code (EN)</option>
                    <option value="name">Full name (English)</option>
                </select>
            </div>

            <ToggleControl
                label="Show globe icon"
                checked={content.showIcon !== false}
                onChange={(value) => handleContentChange('showIcon', value)}
            />

            <div>
                <label className="mb-1 block text-xs text-gray-600">Accessible Label</label>
                <input
                    type="text"
                    value={content.ariaLabel || ''}
                    onChange={(event) => handleContentChange('ariaLabel', event.target.value)}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    placeholder="Change language"
                />
            </div>
        </div>
    );
}
