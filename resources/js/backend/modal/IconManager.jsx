import { Search, X } from 'lucide-react';
import { useMemo, useState, useEffect } from 'react';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@backend/components/ui/dialog';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import { iconNames } from '@backend/helpers/iconRegistry';

export function IconManager({ isOpen, onClose, onSelect, selectedIconName = 'Heart' }) {
    const [query, setQuery] = useState('');
    const [selectedIcon, setSelectedIcon] = useState(selectedIconName);

    useEffect(() => {
        if (isOpen) {
            setSelectedIcon(selectedIconName || 'Heart');
            setQuery('');
        }
    }, [isOpen, selectedIconName]);

    const filteredIcons = useMemo(() => {
        const keyword = String(query || '').trim().toLowerCase();
        const safeNames = Array.isArray(iconNames) ? iconNames : [];
        if (!keyword) return safeNames;
        return safeNames.filter((name) => name.toLowerCase().includes(keyword));
    }, [query]);

    const visibleIcons = Array.isArray(filteredIcons) ? filteredIcons : [];

    const handleSelect = () => {
        onSelect?.(selectedIcon || 'Heart');
        onClose?.();
    };

    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose?.()}>
            <DialogContent
                className="flex h-[85vh] w-full max-w-6xl flex-col overflow-hidden p-0"
                showCloseButton={false}
            >
                <DialogHeader className="flex-row items-center justify-between border-b border-gray-200 px-5 py-4">
                    <DialogTitle>Select Icon</DialogTitle>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded p-1 text-gray-500 hover:bg-gray-100"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </DialogHeader>

                {/* Search */}
                <div className="border-b border-gray-200 px-5 py-3">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            autoFocus
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search icons..."
                            className="w-full rounded border border-gray-300 py-2 pl-9 pr-3 text-sm"
                        />
                    </div>
                    <p className="mt-2 text-xs text-gray-500">{visibleIcons.length} icons available</p>
                </div>

                {/* Icon Grid */}
                <div className="flex-1 overflow-y-auto px-5 py-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7">
                        {visibleIcons.map((name) => {
                            const active = selectedIcon === name;
                            return (
                                <button
                                    key={name}
                                    type="button"
                                    onClick={() => setSelectedIcon(name)}
                                    className={`rounded-md border px-3 py-4 text-center transition ${active ? 'border-blue-500 bg-blue-50' : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'}`}
                                    title={name}
                                >
                                    <div className="mb-2 flex justify-center text-gray-700">
                                        <DynamicIcon name={name} size={22} />
                                    </div>
                                    <div className="truncate text-xs text-gray-600">{name}</div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end border-t border-gray-200 px-5 py-3 gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleSelect}
                        className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                    >
                        Select Icon
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
