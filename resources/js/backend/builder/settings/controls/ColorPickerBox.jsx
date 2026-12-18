import { Ban, Check, Palette } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { brandColorKey, brandColors, brandColorValue, resolveBrandColor } from '@/shared/brandColors';

const colorInputValue = (...values) => (
    values.map(resolveBrandColor).find((value) => /^#[0-9a-f]{6}$/i.test(String(value || '').trim())) || '#ffffff'
);

const CLEARED_COLORS = ['', 'inherit', 'transparent', 'unset'];

/** Theme colors of the site: choosing one links the widget to Theme settings, so it changes when they change. */
function ThemeColorMenu({ value, onChange }) {
    const colors = brandColors();
    const [position, setPosition] = useState(null);
    const button = useRef(null);
    const menu = useRef(null);
    const selected = brandColorKey(value);

    useEffect(() => {
        if (!position) return undefined;
        const close = (event) => {
            if (!menu.current?.contains(event.target) && !button.current?.contains(event.target)) setPosition(null);
        };
        const closeOnKey = (event) => event.key === 'Escape' && setPosition(null);
        const closeOnScroll = (event) => !menu.current?.contains(event.target) && setPosition(null);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', closeOnKey);
        window.addEventListener('scroll', closeOnScroll, true);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', closeOnKey);
            window.removeEventListener('scroll', closeOnScroll, true);
        };
    }, [position]);

    if (!colors.length) return null;

    const toggle = () => {
        if (position) {
            setPosition(null);
            return;
        }
        const rect = button.current.getBoundingClientRect();
        // Fixed, so the settings panel's scrolling cannot cut the menu off.
        setPosition({ top: Math.min(rect.bottom + 4, window.innerHeight - 190), right: Math.max(8, window.innerWidth - rect.right) });
    };

    return (
        <>
            <button
                ref={button}
                type="button"
                onClick={toggle}
                aria-expanded={Boolean(position)}
                aria-haspopup="menu"
                aria-label="Theme colors"
                title={selected ? 'Linked to a Theme color' : 'Theme colors'}
                className={`grid h-8 w-7 cursor-pointer place-items-center border-r ${selected ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:text-gray-800'}`}
            >
                <Palette size={15} />
            </button>
            {position ? (
                <div ref={menu} role="menu" style={position} className="fixed z-[9999] w-52 rounded-lg border bg-white p-2 shadow-xl">
                    <p className="px-1.5 pb-1 text-xs font-semibold text-gray-700">Theme colors</p>
                    {colors.map((color) => {
                        const active = selected === color.key;
                        return (
                            <button
                                key={color.key}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                onClick={() => {
                                    onChange(brandColorValue(color));
                                    setPosition(null);
                                }}
                                className={`flex w-full cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-left text-xs hover:bg-gray-100 ${active ? 'font-semibold text-gray-900' : 'text-gray-700'}`}
                            >
                                <span className="h-4 w-4 shrink-0 rounded-full border" style={{ backgroundColor: color.value }} />
                                <span className="flex-1">{color.label}</span>
                                {active ? <Check size={14} /> : null}
                            </button>
                        );
                    })}
                    <p className="mt-1 border-t px-1.5 pt-1.5 text-[11px] leading-4 text-gray-500">
                        Changes with Theme settings. The color box next to it sets a custom color for this part only.
                    </p>
                </div>
            ) : null}
        </>
    );
}

export default function ColorPickerBox({
    value = '',
    onChange,
    defaultColor = null,
    resetValue = defaultColor,
    showReset = true,
    inputRef = null,
}) {
    const normalizedResetValue = String(resetValue ?? '').trim().toLowerCase();
    const clearsColor = CLEARED_COLORS.includes(normalizedResetValue);
    const hasCustomColor = Boolean(value && !CLEARED_COLORS.includes(String(value).trim().toLowerCase()));

    return (
        <div className="mb-1 flex w-fit items-center justify-between gap-0 rounded border">
            <ThemeColorMenu value={value} onChange={onChange} />
            <input
                ref={inputRef}
                type="color"
                value={colorInputValue(value, defaultColor)}
                onChange={(event) => onChange(event.target.value)}
                className={`h-8 w-9 cursor-pointer border-r px-0.5 ${hasCustomColor ? '' : 'opacity-45'}`}
                title="Custom color"
            />

            {showReset ? (
                <button
                    type="button"
                    onClick={() => onChange(resetValue)}
                    className="h-8 cursor-pointer"
                    title={clearsColor ? 'Clear color' : 'Reset to default color'}
                    aria-label={clearsColor ? 'Clear color' : 'Reset to default color'}
                >
                    <Ban className="mt-1 mr-1 h-6 w-6 p-0.5 text-red-500" />
                </button>
            ) : null}
        </div>
    );
}
