import { useState } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';
import { IconManager } from '@backend/modal/IconManager';
import ToggleControl from '@backend/builder/settings/controls/ToggleControl';

const inputClass = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500';

const Field = ({ label, children }) => (
    <label className="block space-y-1.5">
        <span className="block text-xs font-semibold text-gray-600">{label}</span>
        {children}
    </label>
);

export default function SearchAction({ section, handleContentChange }) {
    const content = section?.content || {};
    const [iconTarget, setIconTarget] = useState(null);
    const showButton = content.showButton !== false;

    const iconField = (label, name, fallback) => (
        <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-gray-600">{label}</span>
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => setIconTarget(name)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-gray-200 bg-white p-2 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
                        <DynamicIcon name={content[name] || fallback} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-700">
                            {content[name] || 'No icon'}
                        </span>
                        <span className="block text-[11px] text-gray-500">Click to choose an icon</span>
                    </span>
                </button>
                {content[name] ? (
                    <button
                        type="button"
                        title={`Remove ${label.toLowerCase()}`}
                        onClick={() => handleContentChange(name, '')}
                        className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                        Remove
                    </button>
                ) : null}
            </div>
        </div>
    );

    return (
        <div className="space-y-4">
            <Field label="Input Placeholder">
                <input className={inputClass} value={content.placeholder || ''} onChange={(event) => handleContentChange('placeholder', event.target.value)} placeholder="Search..." />
            </Field>
            <Field label="Results page link (optional)">
                <input className={inputClass} value={content.customLink || ''} onChange={(event) => handleContentChange('customLink', event.target.value)} placeholder="/country" />
                <span className="block text-[11px] leading-4 text-gray-500">
                    Leave empty to filter the list on this page.
                </span>
            </Field>
            <Field label="Search URL Parameter">
                <input className={inputClass} value={content.queryParameter || 'q'} onChange={(event) => handleContentChange('queryParameter', event.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))} placeholder="q" />
                <span className="block text-[11px] leading-4 text-gray-500">
                    Examples: q, search, keyword, or category.
                </span>
            </Field>
            {iconField('Search icon', 'icon', 'Search')}
            <div className="rounded-lg border border-gray-200 px-3 py-2">
                <ToggleControl
                    label="Show Search Button"
                    checked={showButton}
                    onChange={(checked) => handleContentChange('showButton', checked)}
                />
            </div>

            {showButton ? (
                <div className="space-y-3 rounded-lg border border-gray-200 p-3">
                    <Field label="Button Text (optional)">
                        <input className={inputClass} value={content.buttonText || ''} onChange={(event) => handleContentChange('buttonText', event.target.value)} placeholder="Add text beside the icon" />
                    </Field>
                    {iconField('Button icon', 'buttonIcon', 'ArrowRight')}
                </div>
            ) : null}

            <IconManager
                isOpen={Boolean(iconTarget)}
                onClose={() => setIconTarget(null)}
                onSelect={(name) => {
                    handleContentChange(iconTarget, String(name || 'Search'));
                    setIconTarget(null);
                }}
                selectedIconName={content[iconTarget] || 'Search'}
            />
        </div>
    );
}
