// Small shared pieces of the public pages (doctors, medicines, pharmacies): page head with one search box,
// filter chip, breadcrumb, loading skeleton, map / call links. One look across the public site.

import { Link } from 'react-router-dom';
import { Search, X, ChevronRight, Phone, MapPin } from 'lucide-react';
import { cx } from '../lib/format';

export function Chip({ on, onClick, children }) {
    return (
        <button type="button" onClick={onClick} aria-pressed={on} className={cx('h-10 shrink-0 rounded-xl px-3.5 text-sm font-medium ring-1 transition', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-line hover:bg-slate-50')}>
            {children}
        </button>
    );
}

/** Title + one line + the page's one search box (+ filters below as children). */
export function PageHead({ title, text, q, onQ, placeholder, label, children }) {
    return (
        <section className="border-b border-line/70 bg-gradient-to-b from-brand-50/70 to-canvas">
            <div className="mx-auto max-w-6xl px-4 pb-6 pt-8 sm:pt-12">
                <h1 className="font-display text-[2rem] leading-tight text-ink sm:text-[2.6rem]">{title}</h1>
                {text && <p className="mt-2 max-w-2xl text-[15px] text-slate-600">{text}</p>}
                {onQ && (
                    <label className="mt-5 flex h-14 items-center gap-2 rounded-2xl bg-white px-4 shadow-sm ring-1 ring-line focus-within:ring-2 focus-within:ring-brand-500">
                        <Search className="h-5 w-5 shrink-0 text-brand-700" />
                        <input value={q} onChange={(e) => onQ(e.target.value)} placeholder={placeholder} aria-label={label || title} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
                        {q && (
                            <button type="button" onClick={() => onQ('')} aria-label="মুছুন" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </label>
                )}
                {children}
            </div>
        </section>
    );
}

/** ওষুধ › Napa 500 */
export function Crumbs({ items }) {
    return (
        <nav aria-label="পথ" className="flex flex-wrap items-center gap-1 text-sm text-muted">
            {items.map(([label, to], i) => (
                <span key={label} className="inline-flex items-center gap-1">
                    {i > 0 && <ChevronRight className="h-3.5 w-3.5" />}
                    {to ? <Link to={to} className="hover:text-ink hover:underline">{label}</Link> : <span className="text-ink">{label}</span>}
                </span>
            ))}
        </nav>
    );
}

/** Grey placeholder cards while data loads — never a blank page. */
export function SkeletonCards({ n = 6, h = 'h-28', className }) {
    return (
        <div className={cx('grid gap-3 sm:grid-cols-2 lg:grid-cols-3', className)} aria-busy="true" aria-label="লোড হচ্ছে">
            {Array.from({ length: n }, (_, i) => (
                <div key={i} className={cx('animate-pulse rounded-2xl bg-white ring-1 ring-line', h)}>
                    <div className="m-4 h-4 w-2/3 rounded bg-slate-100" />
                    <div className="mx-4 h-3 w-1/2 rounded bg-slate-100" />
                </div>
            ))}
        </div>
    );
}

// with a point → turn-by-turn route in the phone's Google Maps app; without → search the name
export const mapUrl = (p) => (p?.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p?.address || p?.name || '')}`);

export function CallLink({ phone, className, children }) {
    if (!phone) return null;
    return (
        <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={cx('inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 text-sm font-medium ring-1 ring-line hover:bg-slate-50', className)}>
            <Phone className="h-4 w-4" /> {children || 'ফোন'}
        </a>
    );
}

export function MapLink({ place, className }) {
    return (
        <a href={mapUrl(place)} target="_blank" rel="noreferrer" className={cx('inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 text-sm font-medium ring-1 ring-line hover:bg-slate-50', className)}>
            <MapPin className="h-4 w-4" /> {place?.lat != null ? 'পথ দেখুন' : 'ম্যাপ'}
        </a>
    );
}

/** Scroll to a section on the same page. (HashRouter: a plain href="#id" would change the route.) */
export const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

/** "লোড হয়নি — আবার চেষ্টা করুন" with a retry. */
export function LoadError({ error, onRetry }) {
    return (
        <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-200">
            {error}{' '}
            <button type="button" onClick={onRetry} className="font-semibold underline">আবার চেষ্টা করুন</button>
        </div>
    );
}
