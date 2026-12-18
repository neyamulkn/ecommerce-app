import { ChevronDown, ChevronRight, Menu as MenuIcon, X } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';

import { resolveActiveDevice, resolveResponsiveValue } from './helpers/useInlineStyle';

const getValue = (settings, key, fallback) => settings?.menu?.[key] ?? settings?.[key] ?? fallback;
const menuItemsCache = new Map();
const menuItemsRequests = new Map();

const getMenuItems = async (menuId) => {
    const key = String(menuId || '');

    if (!key) return [];
    if (menuItemsCache.has(key)) return menuItemsCache.get(key);
    if (menuItemsRequests.has(key)) return menuItemsRequests.get(key);

    const request = fetch(`/api/v1/menus/id/${encodeURIComponent(menuId)}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
    })
        .then((response) => {
            if (!response.ok) throw new Error(`Menu request failed with ${response.status}`);
            return response.json();
        })
        .then((payload) => {
            const items = Array.isArray(payload?.items) ? payload.items : [];
            menuItemsCache.set(key, items);
            return items;
        })
        .finally(() => {
            menuItemsRequests.delete(key);
        });

    menuItemsRequests.set(key, request);
    return request;
};

const normalizeMenuItems = (items) => {
    const source = Array.isArray(items) ? items : [];
    const itemMap = new Map();

    source.forEach((item) => {
        itemMap.set(String(item.id), {
            id: item.id,
            parentId: item.parent_id ?? item.parentId ?? null,
            title: item.title || 'Menu Item',
            url: item.url || '#',
            target: item.target === '_blank' ? '_blank' : undefined,
            sortOrder: Number(item.sort_order ?? item.sortOrder ?? 0),
            children: Array.isArray(item.children) ? normalizeMenuItems(item.children) : [],
        });
    });

    const rootItems = [];

    itemMap.forEach((item) => {
        const parent = item.parentId ? itemMap.get(String(item.parentId)) : null;
        if (parent && parent.id !== item.id) {
            parent.children.push(item);
        } else {
            rootItems.push(item);
        }
    });

    const sortItems = (list) => list
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item) => ({ ...item, children: sortItems(item.children || []) }));

    return sortItems(rootItems);
};

const isActiveUrl = (url) => {
    if (typeof window === 'undefined') return false;

    const href = String(url || '').trim();
    if (!href || href === '#') return false;

    try {
        const target = new URL(href, window.location.origin);
        return target.pathname.replace(/\/$/, '') === window.location.pathname.replace(/\/$/, '');
    } catch {
        return false;
    }
};

export default function Menu({ data = {}, settings = {}, deviceType }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [mobileOpen, setMobileOpen] = useState(false);
    const activeDevice = resolveActiveDevice(deviceType);
    const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const className = `builder-menu-${instanceId}`;
    const menuId = data?.menu_id;
    const menu = settings?.menu || {};
    const orientation = getValue(settings, 'orientation', 'horizontal');
    const itemGap = Math.max(0, Number(getValue(settings, 'itemGap', 12)) || 0);
    const fontSize = Math.max(10, Number(getValue(settings, 'fontSize', 15)) || 15);
    const fontWeight = getValue(settings, 'fontWeight', '500');
    const color = getValue(settings, 'color', '#1f2937');
    const hoverColor = getValue(settings, 'hoverColor', '#2563eb');
    const itemBgColor = getValue(settings, 'itemBgColor', 'transparent');
    const hoverBgColor = getValue(settings, 'hoverBgColor', '#f3f4f6');
    const activeColor = getValue(settings, 'activeColor', '#1d4ed8');
    const dropdownBgColor = getValue(settings, 'dropdownBgColor', '#ffffff');
    const dropdownBorderColor = getValue(settings, 'dropdownBorderColor', '#e5e7eb');
    const paddingX = Math.max(0, Number(getValue(settings, 'paddingX', 10)) || 0);
    const paddingY = Math.max(0, Number(getValue(settings, 'paddingY', 6)) || 0);
    const borderRadius = Math.max(0, Number(getValue(settings, 'borderRadius', 6)) || 0);
    const alignment = resolveResponsiveValue(settings?.menuAlignment ?? settings?.alignment, activeDevice, 'left');
    const isMobile = activeDevice === 'mobile';
    const collapseOnMobile = menu.collapseOnMobile !== false;
    const menuTree = useMemo(() => normalizeMenuItems(items), [items]);

    useEffect(() => {
        if (!menuId) {
            setItems([]);
            setError('');
            return;
        }

        let active = true;

        const requestKey = String(menuId);

        if (menuItemsCache.has(requestKey)) {
            setItems(menuItemsCache.get(requestKey));
            setLoading(false);
            setError('');
            return () => {
                active = false;
            };
        }

        setLoading(true);
        setError('');

        getMenuItems(menuId)
            .then((menuItems) => {
                if (!active) return;
                setItems(menuItems);
            })
            .catch(() => {
                if (!active) return;
                setItems([]);
                setError('Menu items could not be loaded.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [menuId]);

    if (!menuId) {
        return (
            <div className="rounded border border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                Select a menu.
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex gap-2">
                {[1, 2, 3].map((item) => (
                    <span key={item} className="h-8 w-20 animate-pulse rounded bg-gray-100" />
                ))}
            </div>
        );
    }

    if (error) {
        return <p className="text-sm text-red-500">{error}</p>;
    }

    if (menuTree.length === 0) {
        return <p className="text-sm text-gray-500">This menu has no items.</p>;
    }

    const rootStyle = {
        display: 'flex',
        justifyContent: alignment === 'right' ? 'flex-end' : alignment === 'center' ? 'center' : 'flex-start',
    };
    const listStyle = {
        display: 'flex',
        flexDirection: orientation === 'vertical' ? 'column' : 'row',
        flexWrap: orientation === 'horizontal' ? 'wrap' : 'nowrap',
        gap: `${itemGap}px`,
        listStyle: 'none',
        padding: 0,
        margin: 0,
        fontSize: `${fontSize}px`,
        fontWeight,
    };
    const linkStyle = {
        color,
        backgroundColor: itemBgColor,
        borderRadius: `${borderRadius}px`,
        padding: `${paddingY}px ${paddingX}px`,
    };

    return (
        <nav className={className} style={rootStyle} aria-label={data?.label || 'Menu'}>
            <style>
                {`
                    .${className} .builder-menu-link {
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                        min-height: 34px;
                        white-space: nowrap;
                        text-decoration: none;
                        line-height: 1.4;
                        transition: color 160ms ease, background-color 160ms ease, transform 160ms ease;
                    }
                    .${className} .builder-menu-link:hover,
                    .${className} .builder-menu-item:focus-within > .builder-menu-link {
                        color: ${hoverColor} !important;
                        background-color: ${hoverBgColor};
                    }
                    .${className} .builder-menu-link[aria-current="page"] {
                        color: ${activeColor} !important;
                    }
                    .${className} .builder-menu-item {
                        position: relative;
                    }
                    .${className} .builder-submenu {
                        display: flex;
                        visibility: hidden;
                        opacity: 0;
                        pointer-events: none;
                        min-width: 180px;
                        list-style: none;
                        margin: 0;
                        padding: 0px;
                        border: 1px solid ${dropdownBorderColor};
                        border-radius: 10px;
                        background: ${dropdownBgColor};
                        box-shadow: 0 18px 40px rgba(15, 23, 42, 0.14);
                        transform: translateY(4px);
                        transition: opacity 160ms ease, transform 160ms ease, visibility 160ms ease;
                        z-index: 30;
                    }
                    .${className} .builder-menu-item:hover {
                        z-index: 31;
                    }
                    .${className} .builder-menu-item:hover > .builder-submenu,
                    .${className} .builder-menu-item:focus-within > .builder-submenu {
                        visibility: visible;
                        opacity: 1;
                        pointer-events: auto;
                        transform: translateY(0);
                    }
                    .${className} .builder-submenu .builder-menu-link {
                        width: 100%;
                        justify-content: space-between;
                    }
                `}
            </style>

            <div className="w-full">
                {data?.label ? (
                    <div className="mb-2 text-sm font-semibold text-gray-700">
                        {data.label}
                    </div>
                ) : null}

                {isMobile && collapseOnMobile ? (
                    <button
                        type="button"
                        onClick={() => setMobileOpen((open) => !open)}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700"
                        aria-expanded={mobileOpen}
                    >
                        {mobileOpen ? <X size={18} /> : <MenuIcon size={18} />}
                        {data?.mobileLabel || 'Menu'}
                    </button>
                ) : null}

                {(!isMobile || !collapseOnMobile || mobileOpen) ? (
                    <MenuList
                        items={menuTree}
                        orientation={isMobile ? 'vertical' : orientation}
                        style={{ ...listStyle, flexDirection: isMobile ? 'column' : listStyle.flexDirection }}
                        linkStyle={linkStyle}
                        submenuDirection={menu.submenuDirection || 'bottom'}
                        mobile={isMobile}
                    />
                ) : null}
            </div>
        </nav>
    );
}

function MenuList({ items, orientation, style, linkStyle, submenuDirection, depth = 0, mobile = false }) {
    const submenuStyle = mobile
        ? {
            position: 'static',
            visibility: 'visible',
            opacity: 1,
            pointerEvents: 'auto',
            transform: 'none',
            flexDirection: 'column',
            boxShadow: 'none',
            border: 0,
            paddingLeft: '12px',
        }
        : depth === 1 && orientation === 'horizontal'
        ? {
            position: 'absolute',
            top: 'calc(100% + 0px)',
            left: submenuDirection === 'right' ? 'auto' : 0,
            right: submenuDirection === 'right' ? 0 : 'auto',
            flexDirection: 'column',
            gap: '4px',
            zIndex: 99,
        }
        : {
            position: 'absolute',
            top: 0,
            left: submenuDirection === 'right' ? 'auto' : 'calc(100% + 0px)',
            right: submenuDirection === 'right' ? 'calc(100% + 0px)' : 'auto',
            flexDirection: 'column',
            gap: '4px',
            zIndex: 99,
        };

    return (
        <ul className={depth > 0 ? 'builder-submenu' : ''} style={depth > 0 ? submenuStyle : style}>
            {items.map((item) => {
                const hasChildren = item.children?.length > 0;

                return (
                    <li key={item.id} className="builder-menu-item">
                        <a
                            href={item.url}
                            target={item.target}
                            rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                            aria-current={isActiveUrl(item.url) ? 'page' : undefined}
                            className="builder-menu-link"
                            style={linkStyle}
                        >
                            <span>{item.title}</span>
                            {hasChildren ? (
                                depth === 0 && orientation === 'horizontal' ? (
                                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                                ) : (
                                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                                )
                            ) : null}
                        </a>

                        {hasChildren ? (
                            <MenuList
                                items={item.children}
                                orientation={orientation}
                                style={style}
                                linkStyle={linkStyle}
                                submenuDirection={submenuDirection}
                                depth={depth + 1}
                                mobile={mobile}
                            />
                        ) : null}
                    </li>
                );
            })}
        </ul>
    );
}
