import { useState } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';
import { IconManager } from '@backend/modal/IconManager';

export default function Icon({ section, handleContentChange }) {
    const content = section?.content || {};
    const [isModalOpen, setIsModalOpen] = useState(false);

    const handleIconSelect = (iconName) => {
        handleContentChange('iconName', iconName || 'Heart');
    };

    return (
        <>
            <div className="space-y-3">
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Selected Icon</label>
                    <div className="flex items-center justify-between rounded border border-gray-300 bg-white px-3 py-2">
                        <div className="flex items-center gap-2">
                            <DynamicIcon name={content?.iconName || 'Heart'} size={18} />
                            <span className="text-sm text-gray-700">{content?.iconName || 'Heart'}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(true)}
                            className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                            Choose Icon
                        </button>
                    </div>
                </div>
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Label Text</label>
                    <input
                        type="text"
                        value={content?.label || ''}
                        onChange={(e) => handleContentChange('label', e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                </div>

                <div>
                    <label className="mb-1 block text-xs text-gray-600">Link (optional)</label>
                    <input
                        type="url"
                        value={content?.link || ''}
                        onChange={(e) => handleContentChange('link', e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="https://..."
                    />
                </div>
            </div>

            <IconManager
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSelect={handleIconSelect}
                selectedIconName={content?.iconName || 'Heart'}
            />
        </>
    );
}
