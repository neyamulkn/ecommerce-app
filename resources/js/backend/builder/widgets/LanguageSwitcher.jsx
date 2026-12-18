import { Check, ChevronDown, Globe2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useLocale } from '@frontend/context/LocaleContext';
import { loadAvailableLocales } from '@frontend/translationsLoader';

let languageCache = null;
let languageRequest = null;

const getLanguages = () => {
    if (languageCache) return Promise.resolve(languageCache);

    languageRequest ??= loadAvailableLocales()
        .then((languages) => {
            languageCache = languages;
            return languageCache;
        })
        .finally(() => {
            languageRequest = null;
        });

    return languageRequest;
};

export default function LanguageSwitcher({ data = {}, settings = {} }) {
    const { languages: contextLanguages = [], locale, setLocale } = useLocale();
    const [languages, setLanguages] = useState(contextLanguages.length > 0 ? contextLanguages : languageCache || []);
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    const style = settings?.languageSwitcher || {};

    useEffect(() => {
        if (contextLanguages.length > 0) {
            setLanguages(contextLanguages);
            return undefined;
        }

        let active = true;

        getLanguages().then((items) => {
            if (active) setLanguages(items);
        }).catch(() => {});

        return () => {
            active = false;
        };
    }, [contextLanguages]);

    useEffect(() => {
        const close = (event) => {
            if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };

        document.addEventListener('pointerdown', close);
        return () => document.removeEventListener('pointerdown', close);
    }, []);

    const current = useMemo(() => (
        languages.find((language) => language.code === locale)
        || languages.find((language) => language.is_default)
        || languages[0]
    ), [languages, locale]);

    if (!current) return null;

    const buttonStyle = {
        color: style.textColor || '#0a1e45',
        backgroundColor: style.backgroundColor || 'transparent',
        border: `1px solid ${style.borderColor || 'transparent'}`,
        borderRadius: `${Number(style.borderRadius ?? 999)}px`,
        fontSize: `${Number(style.fontSize ?? 14)}px`,
        fontWeight: style.fontWeight || '600',
        padding: `${Number(style.paddingY ?? 8)}px ${Number(style.paddingX ?? 10)}px`,
    };

    const chooseLanguage = (code) => {
        setLocale(code);
        setOpen(false);
    };

    return (
        <div ref={rootRef} className="relative inline-flex">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                className="inline-flex items-center gap-1.5 transition-colors"
                style={buttonStyle}
                aria-label={data.ariaLabel || 'Change language'}
                aria-expanded={open}
                onMouseEnter={(event) => { event.currentTarget.style.color = style.hoverColor || '#007bff'; }}
                onMouseLeave={(event) => { event.currentTarget.style.color = style.textColor || '#0a1e45'; }}
            >
                {data.showIcon !== false ? <Globe2 size={16} aria-hidden="true" /> : null}
                <span>{data.display === 'name' ? current.label : current.code.toUpperCase()}</span>
                <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>

            {open ? (
                <div
                    className="absolute right-0 top-full z-50 mt-2 min-w-44 rounded-xl border bg-white p-1.5 shadow-xl"
                    style={{ borderColor: style.borderColor && style.borderColor !== 'transparent' ? style.borderColor : '#e5e7eb' }}
                >
                    {languages.map((language) => (
                        <button
                            key={language.code}
                            type="button"
                            onClick={() => chooseLanguage(language.code)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                        >
                            <span>{language.label}</span>
                            {current.code === language.code ? <Check size={15} aria-hidden="true" /> : null}
                        </button>
                    ))}
                </div>
            ) : null}
        </div>
    );
}
