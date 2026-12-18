import { ImagePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import MediaManagerModal from '@backend/modal/media/MediaManagerModal';

export default function Logo({ section, handleContentChange }) {
  const [openMediaManagerModal, setOpenMediaManagerModal] = useState(false);
  const content = section?.content || {};
  const source = content?.logoSource || 'branding';

  return (
    <div className="space-y-3">
      <div>
        <label className="mb-1 block text-xs text-gray-600">Logo Source</label>
        <select
          value={source}
          onChange={e => handleContentChange('logoSource', e.target.value)}
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="branding">Branding Settings</option>
          <option value="url">Custom URL</option>
          <option value="upload">Custom Upload / Media Library</option>
        </select>
      </div>

      {source === 'branding' ? (
        <div>
          <label className="mb-1 block text-xs text-gray-600">Branding Logo</label>
          <select
            value={content?.brandingKey || 'main_logo'}
            onChange={e => handleContentChange('brandingKey', e.target.value)}
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="main_logo">Main logo</option>
          </select>
          <p className="mt-1 text-[11px] leading-4 text-gray-400">
            The image stays synchronized with Branding Settings.
          </p>
        </div>
      ) : source === 'url' ? (
        <div>
          <label className="mb-1 block text-xs text-gray-600">Logo URL</label>
          <input
            type="url"
            value={content?.src || ''}
            onChange={e => handleContentChange('src', e.target.value)}
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            placeholder="https://..."
          />
        </div>
      ) : (
        <div className="space-y-2">
          <label className="mb-1 block text-xs text-gray-600">Logo</label>
          {content?.src ? (
            <div className="overflow-hidden rounded border border-gray-200">
              <img src={content.src} alt={content?.alt || 'logo-preview'} className="h-20 w-full object-contain" />
              <div className="flex items-center justify-end gap-2 bg-white p-2">
                <button
                  type="button"
                  onClick={() => setOpenMediaManagerModal(true)}
                  className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700"
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={() => handleContentChange('src', '')}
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
              onClick={() => setOpenMediaManagerModal(true)}
              className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-gray-300 bg-gray-50 px-3 py-5 text-sm text-gray-700"
            >
              <ImagePlus className="h-4 w-4" />
              Select Logo
            </button>
          )}

          <MediaManagerModal
            isOpen={openMediaManagerModal}
            onClose={() => setOpenMediaManagerModal(false)}
            onSelect={imageUrl => {
              handleContentChange('src', imageUrl);
              setOpenMediaManagerModal(false);
            }}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs text-gray-600">Alt Text</label>
          <input
            type="text"
            value={content?.alt || ''}
            onChange={e => handleContentChange('alt', e.target.value)}
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            placeholder="Logo alt text"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray-600">Link</label>
          <input
            type="text"
            value={content?.link || ''}
            onChange={e => handleContentChange('link', e.target.value)}
            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
            placeholder="/ or https://..."
          />
        </div>
      </div>
    </div>
  );
}
