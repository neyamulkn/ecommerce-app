import { useEffect, useState } from 'react';

import api from '@backend/api/axios';

let cachedMenuOptions = null;
let menuOptionsRequest = null;

const getMenuOptions = async () => {
    if (cachedMenuOptions) return cachedMenuOptions;

    if (!menuOptionsRequest) {
        menuOptionsRequest = api.get('/menus/options')
            .then((res) => {
                const menus = Array.isArray(res.data?.data) ? res.data.data : [];
                cachedMenuOptions = menus;
                return menus;
            })
            .finally(() => {
                menuOptionsRequest = null;
            });
    }

    return menuOptionsRequest;
};

export default function Menu({ section, handleContentChange }) {
    const content = section?.content || {};
    const [menus, setMenus] = useState(cachedMenuOptions || []);
    const [loading, setLoading] = useState(!cachedMenuOptions);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;

        getMenuOptions()
            .then((options) => {
                if (active) setMenus(options);
            })
            .catch(() => {
                if (active) setError('Menus could not be loaded.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    return (
        <div className="space-y-3">
            <div>
                <label className="mb-1 block text-xs text-gray-600">Select Menu</label>
                <select
                    value={content.menu_id || ''}
                    onChange={(event) => handleContentChange('menu_id', event.target.value)}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    disabled={loading}
                >
                    <option value="">{loading ? 'Loading menus...' : 'Select a menu'}</option>
                    {menus.map((menu) => (
                        <option key={menu.id} value={menu.id}>{menu.title}</option>
                    ))}
                </select>
                <p className="mt-1 text-[11px] leading-4 text-gray-400">
                    The same menu can be reused in headers, footers, and page sections.
                </p>
                <a
                    href="/admin/menu"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
                >
                    Manage menus
                </a>
                {error ? <p className="mt-1 text-xs text-red-500">{error}</p> : null}
            </div>

            <div>
                <label className="mb-1 block text-xs text-gray-600">Menu Heading</label>
                <input
                    type="text"
                    value={content.label || ''}
                    onChange={(event) => handleContentChange('label', event.target.value)}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    placeholder="Optional, useful for footer menus"
                />
            </div>
        </div>
    );
}
