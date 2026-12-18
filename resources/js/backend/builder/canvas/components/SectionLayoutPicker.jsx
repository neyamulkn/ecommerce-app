import { X } from 'lucide-react';

import ColumnLayoutPreview from './ColumnLayoutPreview';
import { SECTION_LAYOUT_PRESETS } from '../utils/sectionLayoutPresets';

export default function SectionLayoutPicker({ onSelect, onClose }) {
    return (
        <div className="w-full max-w-2xl rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
            <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-gray-800">Choose a section layout</h3>
                    <p className="mt-0.5 text-xs text-gray-500">
                        You can add, remove, or resize columns later.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-md p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                    title="Close layout picker"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {SECTION_LAYOUT_PRESETS.map((preset) => (
                    <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelect(preset)}
                        className="group rounded-lg border border-gray-200 p-2 text-left transition hover:border-blue-400 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-200"
                        title={preset.description}
                    >
                        <ColumnLayoutPreview
                            widths={preset.widths}
                            className="mb-2 group-hover:border-blue-300"
                        />
                        <span className="block truncate text-xs font-medium text-gray-700">
                            {preset.label}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}
