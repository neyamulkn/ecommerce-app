// Guided demo tours ("ডেমো ট্যুর") for field testing — hand the phone to a pharmacy owner / doctor / patient and the
// app walks them through in plain Bangla. Tours are data in ./scripts.js.
//
// <TourHost/>    global overlay, mounted once in main.jsx (inside HashRouter + StoreProvider): start sheet, step card,
//                spotlight, end-of-tour feedback. Current tour + step live in sessionStorage so a reload continues.
// <TourChooser/> /tour — list of tours.      <TourResults/> /tour/results — saved feedback + "Copy as text" (unlinked).
// <TourPromo/>   card for /portals.          requestTour(id) / ?tour=<id> on any URL → start sheet for that tour.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    Store, Wallet, Stethoscope, HeartPulse, Truck, Compass, X, ChevronLeft, ChevronRight, Minimize2, Maximize2, CheckCircle2, RotateCcw,
    PlayCircle, Star, Copy, Trash2, ArrowLeft, CornerUpLeft, Hand, Flag, Pill, Smartphone,
} from 'lucide-react';
import { qrMatrix } from '../lib/qr';
import { useStore } from '../mock/store';
import { cx } from '../lib/format';
import { confirmAsk } from '../ui/overlays';
import { TOURS, tourById } from './scripts';

const RUN_KEY = 'care-ui-tour';
const FEEDBACK_KEY = 'care-ui-tour-feedback';
const EVT = 'care-tour';
const ICONS = { store: Store, cash: Wallet, doctor: Stethoscope, patient: HeartPulse, truck: Truck, care: Pill };

const BN = '০১২৩৪৫৬৭৮৯';
export const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);

/** Open the start sheet for a tour from anywhere (chooser, promo card, landing). */
export const requestTour = (id) => window.dispatchEvent(new CustomEvent(EVT, { detail: { type: 'ask', id } }));

const ssGet = () => {
    try {
        const v = JSON.parse(sessionStorage.getItem(RUN_KEY) || 'null');
        return v && tourById(v.id) ? v : null;
    } catch {
        return null;
    }
};
const ssSet = (v) => {
    try {
        if (v) sessionStorage.setItem(RUN_KEY, JSON.stringify(v));
        else sessionStorage.removeItem(RUN_KEY);
    } catch {
        /* private mode */
    }
};
export const loadFeedback = () => {
    try {
        const v = JSON.parse(localStorage.getItem(FEEDBACK_KEY) || '[]');
        return Array.isArray(v) ? v : [];
    } catch {
        return [];
    }
};
const saveFeedback = (list) => {
    try {
        localStorage.setItem(FEEDBACK_KEY, JSON.stringify(list));
    } catch {
        /* ignore */
    }
};

const routeOf = (step, state) => (typeof step.route === 'function' ? step.route(state) : step.route);
const pathOf = (r) => (r || '').split('?')[0];
const isTourUi = (el) => !!el?.closest?.('[data-tour-ui]');

function onStepPage(step, pathname, state) {
    const p = pathOf(routeOf(step, state));
    const extra = step.paths || [];
    if (!p && !extra.length) return true;
    return pathname === p || extra.some((x) => pathname === x || pathname.startsWith(`${x}/`));
}

function findTarget(target) {
    if (!target) return null;
    for (const sel of Array.isArray(target) ? target : [target]) {
        let els = [];
        try {
            els = document.querySelectorAll(sel);
        } catch {
            continue;
        }
        for (const el of els) {
            if (isTourUi(el)) continue;
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) return el;
        }
    }
    return null;
}

/** Inside a sticky header / fixed bar (not a dialog)? Then scrolling the page can't move it. */
function pinned(el) {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
        if (p.getAttribute('role') === 'dialog') return false;
        const pos = getComputedStyle(p).position;
        if (pos === 'fixed' || pos === 'sticky') return true;
    }
    return false;
}

/** Height of a fixed bar at the bottom of the screen (bottom nav, POS cart bar, sticky CTA) — the card sits above it. */
function bottomBar() {
    const vh = window.innerHeight;
    const hits = document.elementsFromPoint ? document.elementsFromPoint(window.innerWidth / 2, vh - 6) : [];
    for (const h of hits) {
        if (isTourUi(h)) continue;
        for (let el = h; el && el !== document.body; el = el.parentElement) {
            const cs = getComputedStyle(el);
            if (cs.position === 'fixed' && el.getAttribute('role') !== 'dialog' && !el.querySelector('[role=dialog]')) {
                const top = el.getBoundingClientRect().top;
                if (top > vh * 0.6) return vh - top;
            }
        }
        break;
    }
    return 0;
}

function safeDone(step, state, ctx) {
    if (!step?.done) return false;
    try {
        return !!step.done(state, ctx);
    } catch {
        return false;
    }
}

/* ======================================================================= host */

export default function TourHost() {
    const st = useStore();
    const stRef = useRef(st);
    stRef.current = st;
    const navigate = useNavigate();
    const location = useLocation();
    const locRef = useRef(location);
    locRef.current = location;

    const [run, setRun] = useState(ssGet);
    const [ask, setAsk] = useState(null);
    const [lay, setLay] = useState({ stepId: null, rect: null, dialog: false, inDialog: false, bar: 0, vw: 0, vh: 0, probe: false });
    const [openInDialog, setOpenInDialog] = useState(false);
    const [closing, setClosing] = useState(false);
    const cardRef = useRef(null);
    const scrolled = useRef(null); // { key: tour:step, n: scroll tries, t: last try }
    const lastEl = useRef(null);

    useEffect(() => ssSet(run), [run]);

    const tour = run ? tourById(run.id) : null;
    const step = tour && run.phase === 'run' ? tour.steps[run.i] : null;
    const ctx = run ? { since: run.since, snap: step ? run.snaps?.[step.id] : undefined, pathname: location.pathname } : null;

    /* ---------- entering a step: setup → snapshot → route ---------- */
    const enter = useCallback(
        (base, i) => {
            const t = tourById(base.id);
            const s = t.steps[i];
            const store = stRef.current;
            try {
                s.setup?.(store);
            } catch {
                /* a failing setup must not break the tour */
            }
            const snaps = { ...(base.snaps || {}) };
            if (s.snap && !(s.id in snaps)) {
                try {
                    snaps[s.id] = s.snap(store);
                } catch {
                    /* ignore */
                }
            }
            const r = routeOf(s, store);
            const here = locRef.current;
            if (r && !(pathOf(r) === here.pathname && (s.keep || r === here.pathname + here.search))) navigate(r);
            setOpenInDialog(false);
            setClosing(false);
            setRun({ ...base, i, snaps, phase: 'run', min: false });
        },
        [navigate],
    );

    const start = useCallback(
        (id, fresh) => {
            const t = tourById(id);
            if (!t) return;
            const store = stRef.current;
            if (fresh) {
                store.reset();
                try {
                    localStorage.setItem('care-ui-simple', '0');
                } catch {
                    /* ignore */
                }
            }
            setAsk(null);
            scrolled.current = null;
            // Leave the current page first: a tour that logs out (owner) started from inside a portal would otherwise be
            // bounced to /login?next=… by the portal's guard before step 1's page opens.
            // Navigation is a React transition (it can land after an urgent store update), so wait until the page really
            // changed (max ~1.5 s) before the tour's start() logs out.
            const first = routeOf(t.steps[0], store);
            if (first) navigate(first);
            const begin = () => {
                try {
                    t.start?.(stRef.current);
                } catch {
                    /* ignore */
                }
                enter({ id, since: new Date().toISOString(), snaps: {}, done: {}, fresh: !!fresh }, 0);
            };
            let tries = 0;
            const wait = () => (!first || locRef.current.pathname === pathOf(first) || ++tries > 30 ? begin() : setTimeout(wait, 50));
            wait();
        },
        [enter, navigate],
    );

    /* ---------- launchers: event + ?tour=<id> ---------- */
    useEffect(() => {
        const on = (e) => {
            if (e.detail?.type === 'ask' && tourById(e.detail.id)) setAsk(e.detail.id);
        };
        window.addEventListener(EVT, on);
        // ?tour= before the hash (e.g. a QR code to http://host/?tour=owner)
        try {
            const real = new URLSearchParams(window.location.search);
            const id = real.get('tour');
            if (id) {
                real.delete('tour');
                const q = real.toString();
                window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`);
                if (tourById(id)) setAsk(id);
            }
        } catch {
            /* ignore */
        }
        return () => window.removeEventListener(EVT, on);
    }, []);

    useEffect(() => {
        const p = new URLSearchParams(location.search);
        const id = p.get('tour');
        if (!id) return;
        p.delete('tour');
        const q = p.toString();
        navigate({ pathname: location.pathname, search: q ? `?${q}` : '' }, { replace: true });
        if (tourById(id)) setAsk(id);
    }, [location.search, location.pathname, navigate]);

    /* ---------- measure target / dialogs / bottom bar ---------- */
    const measure = useCallback(() => {
        const s = step;
        const el = s ? findTarget(s.target) : null;
        const dialogs = [...document.querySelectorAll('[role=dialog]')].filter((d) => !isTourUi(d) && d.getBoundingClientRect().width > 0);
        const inDialog = !!el && dialogs.some((d) => d.contains(el));
        // topmost open dialog: where the card may sit without hiding its header (← ফিরুন / ✕) or its footer button
        let dlg = null;
        const topDlg = dialogs[dialogs.length - 1];
        if (topDlg) {
            const dr = topDlg.getBoundingClientRect();
            const hdr = topDlg.querySelector('[data-overlay-close], h2');
            const hb = hdr ? (hdr.closest('.border-b') || hdr).getBoundingClientRect().bottom : dr.top;
            dlg = { id: topDlg.getAttribute('aria-labelledby') || String(dialogs.length), top: Math.round(dr.top), left: Math.round(dr.left), right: Math.round(dr.right), hdr: Math.round(Math.max(dr.top, hb)) };
        }
        let rect = null;
        if (el && el !== lastEl.current) {
            // the spotlight moved to another element (multi-target step: e.g. demo user → "OTP পাঠান") — let it scroll into view again
            lastEl.current = el;
            scrolled.current = null;
        }
        if (el && (!dialogs.length || inDialog)) {
            const r = el.getBoundingClientRect();
            rect = { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) };
            const key = `${run?.id}:${run?.i}:${s.id}`;
            if (scrolled.current?.key !== key) scrolled.current = { key, n: 0, t: 0 };
            const sc = scrolled.current;
            // up to 3 tries, 0.7 s apart — a scroll asked for while a closing sheet still locks the page is lost
            if (sc.n < 3 && Date.now() - sc.t > 700 && pinned(el)) sc.n = 3; // header / bottom-bar buttons never scroll
            if (sc.n < 3 && Date.now() - sc.t > 700) {
                const vh = window.innerHeight;
                const isPhone = window.innerWidth < 640;
                // phones: the step card docks at the bottom; if it would sit on the target and the card can't flip to the top
                // (target starts too high), scroll the target up under the header so most of it shows above the card.
                const cardH = cardRef.current?.offsetHeight || 300;
                const bar = bottomBar();
                const cardTop = vh - (bar ? bar + 8 : 12) - cardH - 8;
                const covered = isPhone && !s.place && !dialogs.length && r.bottom > cardTop && r.top <= cardH + 24 && r.top > 80;
                if (!(r.top < 64 || r.bottom > vh - 120 || covered)) sc.n = 3; // in view — stop; later scrolling is the tester's own
                else {
                    sc.n += 1;
                    sc.t = Date.now();
                    if (isPhone || r.height > vh * 0.6) {
                        el.style.scrollMarginTop = '88px'; // under the sticky header, room for a field label
                        el.scrollIntoView({ block: 'start', behavior: 'smooth' });
                    } else el.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }
            }
        }
        const next = {
            stepId: s?.id,
            rect,
            dialog: dialogs.length > 0,
            dlg,
            inDialog,
            bar: bottomBar(),
            vw: window.innerWidth,
            vh: window.innerHeight,
            probe: s && run ? safeDone(s, stRef.current, { since: run.since, snap: run.snaps?.[s.id], pathname: locRef.current.pathname }) : false,
        };
        setLay((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }, [step, run]);

    useEffect(() => {
        if (!step) return undefined;
        measure();
        const t = setInterval(measure, 350);
        let raf = 0;
        const on = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(measure);
        };
        window.addEventListener('scroll', on, true);
        window.addEventListener('resize', on);
        return () => {
            clearInterval(t);
            cancelAnimationFrame(raf);
            window.removeEventListener('scroll', on, true);
            window.removeEventListener('resize', on);
        };
    }, [step, measure]);

    useEffect(() => {
        if (!lay.dialog) setOpenInDialog(false);
    }, [lay.dialog]);

    /* ---------- done latch ---------- */
    // lay.probe belongs to the step it was measured for — right after "পরের ধাপ" it is still the previous step's result
    const doneNow = !!step && (!!run.done?.[step.id] || (lay.probe && lay.stepId === step.id) || safeDone(step, st, ctx));
    useEffect(() => {
        if (step && doneNow && !run.done?.[step.id]) setRun((r) => ({ ...r, done: { ...r.done, [step.id]: true } }));
    }, [doneNow, step, run]);

    /* ---------- actions ---------- */
    const goNext = () => {
        if (run.i < tour.steps.length - 1) enter(run, run.i + 1);
        else setRun({ ...run, phase: 'feedback' });
    };
    const goBack = () => run.i > 0 && enter(run, run.i - 1);
    const end = () => {
        setRun(null);
        setClosing(false);
    };
    const toStepPage = () => {
        const r = routeOf(step, st);
        if (r) navigate(r);
    };

    /* ---------- render ---------- */
    const phone = (lay.vw || window.innerWidth) < 640;
    const compact = !!step && (run.min || (lay.dialog && !openInDialog));
    const vh = lay.vh || window.innerHeight;
    const cardH = cardRef.current?.offsetHeight || (compact ? 56 : 300);
    const bottomGap = lay.bar ? lay.bar + 8 : 12;

    // Phone + full-screen modal/drawer: the small step pill sits under the dialog's header — push the dialog's scrolling
    // body down by the pill's height so its first row (question, chips…) is never hidden behind the pill.
    const padDlg = !!step && phone && compact && lay.dialog && lay.dlg && lay.dlg.top < 72 ? lay.dlg.id : null;
    useEffect(() => {
        if (!padDlg) return undefined;
        const open = [...document.querySelectorAll('[role=dialog]')].filter((x) => !isTourUi(x) && x.getBoundingClientRect().width > 0);
        const body = open[open.length - 1]?.querySelector(':scope > .overflow-y-auto');
        if (!body) return undefined;
        const prev = body.style.paddingTop;
        body.style.paddingTop = `${(cardRef.current?.offsetHeight || 58) + 16}px`;
        return () => {
            body.style.paddingTop = prev;
        };
    }, [padDlg]);

    let atTop = false;
    if (step) {
        if (lay.dialog) atTop = true;
        else if (step.place) atTop = step.place === 'top';
        else if (lay.rect) {
            const r = lay.rect;
            const bandTop = vh - bottomGap - cardH - 8;
            const sideHit = phone || r.left + r.width > (lay.vw || 1200) - 420;
            const hitsBand = sideHit && r.top < vh - bottomGap + 4 && r.top + r.height > bandTop;
            const cover = (a, b) => Math.max(0, Math.min(r.top + r.height + 6, b) - Math.max(r.top - 6, a));
            if (hitsBand) {
                // the card goes on top when the target starts below it, or when the bottom card would leave
                // almost nothing of the target's top edge visible and the top card hides less
                if (r.top >= cardH + 12) atTop = true;
                else if (bandTop - r.top < 60 && cover(8, 8 + cardH + 4) < cover(bandTop, vh - bottomGap)) atTop = true;
            }
        }
    }

    const vw = lay.vw || window.innerWidth;
    const d = lay.dialog ? lay.dlg : null;
    const dW = compact ? 300 : 400;
    const posStyle = d
        ? phone
            ? // bottom sheet → over the dim backdrop above it; full-screen modal/drawer → just under its header row
              { top: d.top >= 72 ? 'calc(env(safe-area-inset-top, 0px) + 8px)' : d.hdr + 4, left: 8, right: 8 }
            : // desktop: beside the dialog where there is room (a centred modal or a right drawer), else top-right
              vw - d.right >= dW + 24 || d.left < dW + 24
              ? { top: 16, right: 16, width: dW }
              : { top: 16, left: 16, width: dW }
        : phone
        ? atTop
            ? { top: 'calc(env(safe-area-inset-top, 0px) + 8px)', left: 8, right: 8 }
            : { bottom: `calc(env(safe-area-inset-bottom, 0px) + ${bottomGap}px)`, left: 8, right: 8 }
        : atTop
          ? { top: 16, right: 16, width: 400 }
          : { bottom: Math.max(16, bottomGap), right: 16, width: 400 };

    const onPage = step ? onStepPage(step, location.pathname, st) : true;
    const dim = step?.dim !== false;
    const total = tour?.steps.length || 0;

    return (
        <>
            {ask && <StartSheet tour={tourById(ask)} running={run && run.id !== ask ? tourById(run.id) : null} onStart={(fresh) => start(ask, fresh)} onClose={() => setAsk(null)} />}

            {step && lay.rect && (
                <div
                    data-tour-ui
                    aria-hidden
                    className="pointer-events-none fixed z-[55] rounded-2xl transition-all duration-200"
                    style={{
                        top: lay.rect.top - 6,
                        left: lay.rect.left - 6,
                        width: lay.rect.width + 12,
                        height: lay.rect.height + 12,
                        boxShadow: `0 0 0 3px #14a38c, 0 0 0 8px rgba(20,163,140,.35)${dim ? ', 0 0 0 9999px rgba(2,6,23,.5)' : ''}`,
                    }}
                />
            )}

            {step && (
                <div data-tour-ui ref={cardRef} className="fixed z-[58]" style={posStyle} role="region" aria-label="ডেমো ট্যুর">
                    {compact ? (
                        <div className="flex min-h-12 items-center gap-2 rounded-2xl border border-brand-200 bg-white py-1.5 pl-3 pr-1.5 shadow-xl shadow-slate-900/20">
                            <Compass className="h-5 w-5 shrink-0 text-brand-700" />
                            <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-medium text-muted">ধাপ {bn(run.i + 1)}/{bn(total)}</div>
                                <div className="truncate text-[15px] font-semibold">{step.title}</div>
                            </div>
                            {doneNow && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">হয়েছে ✓</span>}
                            <button
                                onClick={() => (lay.dialog ? setOpenInDialog(true) : setRun({ ...run, min: false }))}
                                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-800"
                                aria-label="ট্যুর কার্ড খুলুন"
                            >
                                <Maximize2 className="h-5 w-5" />
                            </button>
                        </div>
                    ) : (
                        <div className="max-h-[70vh] overflow-y-auto rounded-3xl border border-brand-200 bg-white p-4 shadow-2xl shadow-slate-900/25" lang="bn">
                            <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
                                    <Compass className="h-3.5 w-3.5" /> ডেমো ট্যুর · {tour.title}
                                </span>
                                <span className="ml-auto text-sm font-medium tabular-nums text-muted">
                                    ধাপ {bn(run.i + 1)}/{bn(total)}
                                </span>
                                <button
                                    onClick={() => (lay.dialog ? setOpenInDialog(false) : setRun({ ...run, min: true }))}
                                    className="grid h-11 w-11 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"
                                    aria-label="ছোট করুন"
                                    title="ছোট করুন"
                                >
                                    <Minimize2 className="h-5 w-5" />
                                </button>
                            </div>
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${((run.i + 1) / total) * 100}%` }} />
                            </div>
                            <h2 className="mt-3 text-[19px] font-bold leading-snug">{step.title}</h2>
                            <p className="mt-1 text-[16px] leading-relaxed text-slate-700">{step.body}</p>
                            {step.task && (
                                <div className={cx('mt-3 rounded-2xl p-3 ring-1', doneNow ? 'bg-emerald-50 ring-emerald-200' : 'bg-amber-50 ring-amber-200')}>
                                    <div className={cx('flex items-center gap-1.5 text-sm font-semibold', doneNow ? 'text-emerald-800' : 'text-amber-900')}>
                                        {doneNow ? <CheckCircle2 className="h-4 w-4" /> : <Hand className="h-4 w-4" />}
                                        {doneNow ? 'হয়েছে ✓ — এবার “পরের ধাপ” চাপুন' : 'এবার আপনি করুন'}
                                    </div>
                                    <p className={cx('mt-1 text-[16px] leading-relaxed', doneNow ? 'text-emerald-900' : 'text-amber-950')}>{step.task}</p>
                                </div>
                            )}
                            {!onPage && step.route && (
                                <button onClick={toStepPage} className="mt-2 flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-700">
                                    <CornerUpLeft className="h-4 w-4" /> এই ধাপের পাতায় ফিরুন
                                </button>
                            )}
                            <div className="mt-3 grid grid-cols-[1fr_1fr_1.6fr] gap-2">
                                <button onClick={goBack} disabled={run.i === 0} className="flex h-12 items-center justify-center gap-1 rounded-xl border border-line bg-white text-[15px] font-medium disabled:opacity-40">
                                    <ChevronLeft className="h-4 w-4" /> পেছনে
                                </button>
                                <button
                                    onClick={() => (closing ? end() : setClosing(true))}
                                    onBlur={() => setClosing(false)}
                                    className={cx('flex h-12 items-center justify-center gap-1 rounded-xl text-[15px] font-medium', closing ? 'bg-rose-600 text-white' : 'border border-line bg-white text-slate-600')}
                                >
                                    {closing ? 'নিশ্চিত?' : (<><X className="h-4 w-4" /> বন্ধ</>)}
                                </button>
                                <button onClick={goNext} className="flex h-12 items-center justify-center gap-1 rounded-xl bg-brand-700 text-[15px] font-semibold text-white shadow-sm active:bg-brand-900">
                                    {run.i === total - 1 ? (<><Flag className="h-4 w-4" /> শেষ করুন</>) : (<>পরের ধাপ <ChevronRight className="h-4 w-4" /></>)}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {run && run.phase !== 'run' && tour && (
                <FeedbackCard
                    tour={tour}
                    run={run}
                    onSaved={() => setRun({ ...run, phase: 'thanks' })}
                    onSkip={end}
                    onMore={() => {
                        end();
                        navigate('/tour');
                    }}
                />
            )}
        </>
    );
}

/* ======================================================================= start sheet */

function Modal({ children, onClose, label }) {
    useEffect(() => {
        const k = (e) => e.key === 'Escape' && onClose?.();
        document.addEventListener('keydown', k);
        return () => document.removeEventListener('keydown', k);
    }, [onClose]);
    return (
        <div data-tour-ui className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6" lang="bn">
            <div className="anim-fade absolute inset-0 bg-slate-900/50" onClick={onClose} />
            <div aria-label={label} className="anim-sheet relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(env(safe-area-inset-bottom),20px)] shadow-2xl sm:max-w-lg sm:rounded-3xl">
                {children}
            </div>
        </div>
    );
}

function StartSheet({ tour, running, onStart, onClose }) {
    if (!tour) return null;
    const Icon = ICONS[tour.icon] || Compass;
    return (
        <Modal onClose={onClose} label={`ডেমো ট্যুর — ${tour.title}`}>
            <div className="flex items-start gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-700 text-white">
                    <Icon className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-brand-700">ডেমো ট্যুর</div>
                    <h2 className="text-xl font-bold leading-tight">{tour.title}</h2>
                    <div className="mt-0.5 text-sm text-muted">
                        {tour.who} · ~{bn(tour.minutes)} মিনিট · {bn(tour.steps.length)} ধাপ
                    </div>
                </div>
                <button onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="বন্ধ">
                    <X className="h-5 w-5" />
                </button>
            </div>
            <p className="mt-3 text-[16px] leading-relaxed text-slate-700">{tour.intro}</p>
            <ol className="mt-3 space-y-1.5">
                {tour.steps.map((s, i) => (
                    <li key={s.id} className="flex gap-2.5 text-[15px]">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">{bn(i + 1)}</span>
                        <span className="pt-px">{s.title}</span>
                    </li>
                ))}
            </ol>
            <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-[15px] text-amber-900">
                ফোনটা যাকে দেখাবেন তার হাতে দিন। প্রতিটা ধাপে নিচের কার্ডে লেখা থাকবে কী করতে হবে — নিজে করলে সবুজ “হয়েছে ✓” দেখাবে।
            </p>
            {running && <p className="mt-2 text-sm text-muted">চলমান “{running.title}” ট্যুর বন্ধ হয়ে এটা শুরু হবে।</p>}
            <div className="mt-4 grid gap-2">
                <button onClick={() => onStart(true)} className="flex min-h-13 flex-col items-center justify-center rounded-2xl bg-brand-700 px-4 py-2 text-white shadow-sm active:bg-brand-900">
                    <span className="flex items-center gap-2 text-base font-semibold">
                        <RotateCcw className="h-5 w-5" /> নতুন করে শুরু
                    </span>
                    <span className="text-xs text-white/80">ডেমো ডেটা রিসেট হবে — আগের টেস্টারের কাজ মুছে যাবে</span>
                </button>
                <button onClick={() => onStart(false)} className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-white text-[15px] font-medium">
                    <PlayCircle className="h-5 w-5 text-brand-700" /> এখনকার ডেটা নিয়েই শুরু
                </button>
            </div>
        </Modal>
    );
}

/* ======================================================================= feedback */

const Q_USEFUL = [
    { v: 'yes', label: 'হ্যাঁ' },
    { v: 'maybe', label: 'হয়তো' },
    { v: 'no', label: 'না' },
];
const Q_PAY = [0, 500, 1000, 1500];
const USEFUL_BN = { yes: 'হ্যাঁ', maybe: 'হয়তো', no: 'না' };

function Choice({ active, onClick, children, className }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={cx('h-12 rounded-xl text-[16px] font-semibold ring-1 transition active:scale-[0.98]', active ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-line', className)}
        >
            {children}
        </button>
    );
}

function FeedbackCard({ tour, run, onSaved, onSkip, onMore }) {
    const [a, setA] = useState({ useful: null, easy: 0, pay: null, note: '' });
    const doneIds = Object.keys(run.done || {}).filter((k) => run.done[k]);
    const withTask = tour.steps.filter((s) => s.done).length;

    const save = () => {
        const list = loadFeedback();
        list.push({
            tour: tour.id,
            title: tour.title,
            at: new Date().toISOString(),
            started: run.since,
            fresh: !!run.fresh,
            answers: { useful: a.useful, easy: a.easy || null, pay: a.pay, note: a.note.trim() },
            tasksDone: doneIds,
            tasksTotal: withTask,
        });
        saveFeedback(list);
        onSaved();
    };

    if (run.phase === 'thanks')
        return (
            <Modal onClose={onSkip} label="ধন্যবাদ">
                <div className="py-2 text-center">
                    <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                    <h2 className="mt-2 text-xl font-bold">ধন্যবাদ!</h2>
                    <p className="mt-1 text-[16px] text-slate-700">আপনার মত সেভ হয়েছে। এটা আমাদের অ্যাপ আরও সহজ করতে সাহায্য করবে।</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                    <button onClick={onMore} className="flex h-12 items-center justify-center rounded-xl bg-brand-700 font-semibold text-white">আরেকটা ট্যুর</button>
                    <button onClick={onSkip} className="flex h-12 items-center justify-center rounded-xl border border-line bg-white font-medium">বন্ধ</button>
                </div>
            </Modal>
        );

    return (
        <Modal onClose={onSkip} label="আপনার মত">
            <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-brand-700">ট্যুর শেষ · {tour.title}</span>
                <span className="ml-auto text-xs text-muted">
                    নিজে করেছেন {bn(doneIds.length)}/{bn(withTask)}টা কাজ
                </span>
            </div>
            <h2 className="mt-1 text-xl font-bold">আপনার মত</h2>
            <p className="text-sm text-muted">৩টা ট্যাপ — ১৫ সেকেন্ড লাগবে।</p>

            <div className="mt-4">
                <div className="mb-2 text-[16px] font-semibold">১. এটা আপনার কাজে লাগবে?</div>
                <div className="grid grid-cols-3 gap-2">
                    {Q_USEFUL.map((o) => (
                        <Choice key={o.v} active={a.useful === o.v} onClick={() => setA({ ...a, useful: o.v })}>
                            {o.label}
                        </Choice>
                    ))}
                </div>
            </div>

            <div className="mt-4">
                <div className="mb-2 text-[16px] font-semibold">২. ব্যবহার করা কতটা সহজ ছিল?</div>
                <div className="flex justify-between gap-1" role="radiogroup" aria-label="সহজ ছিল? ১ থেকে ৫">
                    {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={a.easy === n} onClick={() => setA({ ...a, easy: n })} className="grid h-13 flex-1 place-items-center rounded-xl active:scale-95" aria-label={`${bn(n)} তারা`}>
                            <Star className={cx('h-9 w-9', n <= a.easy ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
                        </button>
                    ))}
                </div>
                <div className="flex justify-between px-1 text-xs text-muted">
                    <span>কঠিন</span>
                    <span>খুব সহজ</span>
                </div>
            </div>

            <div className="mt-4">
                <div className="mb-2 text-[16px] font-semibold">৩. মাসে কত টাকা দিতে রাজি?</div>
                <div className="grid grid-cols-4 gap-2">
                    {Q_PAY.map((p) => (
                        <Choice key={p} active={a.pay === p} onClick={() => setA({ ...a, pay: p })} className="text-[15px]">
                            ৳{bn(p)}
                        </Choice>
                    ))}
                </div>
            </div>

            <label className="mt-4 block">
                <span className="mb-1 block text-[15px] font-medium">কিছু বলতে চান? (ঐচ্ছিক)</span>
                <textarea
                    value={a.note}
                    onChange={(e) => setA({ ...a, note: e.target.value })}
                    rows={2}
                    placeholder="যেমন: বাকির খাতাটা সবচেয়ে ভালো লেগেছে…"
                    className="w-full rounded-xl border border-line bg-white p-3 text-[16px] outline-none focus:border-brand-500"
                />
            </label>

            <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
                <button onClick={onSkip} className="flex h-12 items-center justify-center rounded-xl border border-line bg-white font-medium text-slate-600">
                    বাদ দিন
                </button>
                <button
                    onClick={save}
                    disabled={!a.useful && !a.easy && a.pay === null && !a.note.trim()}
                    className="flex h-12 items-center justify-center rounded-xl bg-brand-700 text-base font-semibold text-white disabled:opacity-40"
                >
                    জমা দিন
                </button>
            </div>
        </Modal>
    );
}

/* ======================================================================= pages */

function PageShell({ children }) {
    return (
        <div className="min-h-full bg-gradient-to-b from-brand-50 to-canvas" lang="bn">
            <div className="mx-auto max-w-2xl px-4 pb-16 pt-5">{children}</div>
        </div>
    );
}

export function TourChooser() {
    const navigate = useNavigate();
    const [run, setRun] = useState(ssGet);
    useEffect(() => {
        const t = setInterval(() => setRun(ssGet()), 1000);
        return () => clearInterval(t);
    }, []);
    const cur = run ? tourById(run.id) : null;

    return (
        <PageShell>
            <Link to="/portals" className="inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-sm text-slate-600 hover:bg-white">
                <ArrowLeft className="h-4 w-4" /> সব পোর্টাল
            </Link>
            <div className="mt-3 flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-700 text-white">
                    <Compass className="h-6 w-6" />
                </span>
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">ডেমো ট্যুর</h1>
                    <p className="text-[15px] text-muted">অ্যাপ নিজেই ধাপে ধাপে দেখিয়ে দেবে — কাউকে মুখে বোঝাতে হবে না।</p>
                </div>
            </div>

            {cur && run.phase === 'run' && (
                <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-200 bg-white p-4">
                    <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-brand-700">চলছে</div>
                        <div className="font-semibold">
                            {cur.title} — ধাপ {bn(run.i + 1)}/{bn(cur.steps.length)}
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            const s = cur.steps[run.i];
                            navigate(typeof s.route === 'string' ? s.route : s.paths?.[0] || '/portals');
                        }}
                        className="flex h-11 items-center gap-1.5 rounded-xl bg-brand-700 px-4 font-medium text-white"
                    >
                        <PlayCircle className="h-5 w-5" /> চালিয়ে যান
                    </button>
                </div>
            )}

            <div className="mt-5 grid gap-3">
                {TOURS.map((t) => {
                    const Icon = ICONS[t.icon] || Compass;
                    return (
                        <button key={t.id} onClick={() => requestTour(t.id)} className="flex min-h-20 items-center gap-3 rounded-2xl border border-line bg-white p-4 text-left shadow-sm transition hover:border-brand-300 active:scale-[0.99]">
                            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                                <Icon className="h-6 w-6" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-lg font-semibold leading-tight">{t.title}</span>
                                <span className="block text-sm text-muted">{t.who}</span>
                                <span className="mt-1 block text-xs font-medium text-brand-700">
                                    ~{bn(t.minutes)} মিনিট · {bn(t.steps.length)} ধাপ
                                </span>
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                        </button>
                    );
                })}
            </div>
            <PhoneLinkCard />
            <p className="mt-5 text-sm text-muted">টিপ: যেকোনো লিংকের শেষে <code className="rounded bg-white px-1">?tour=owner</code> লাগালে সরাসরি সেই ট্যুর খোলে (owner · cashier · care · doctor · patient · supplier)।</p>
        </PageShell>
    );
}

/* ------------------------------------------------------------------ same-WiFi link for the field test */

const LAN_KEY = 'care-ui-lan-url';
const isLocal = (h) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(h);

/**
 * "ফোনে খুলুন" — the field-test laptop runs `npm run dev` (vite --host); testers' phones on the same WiFi open the
 * "Network:" address vite prints. This card turns that address into a scannable QR of <address>/#/tour.
 * Opened on a phone already (not localhost) → the address is known; on the laptop (localhost) → paste it once (saved).
 */
function PhoneLinkCard() {
    const known = typeof window !== 'undefined' && !isLocal(window.location.hostname) ? `${window.location.origin}${window.location.pathname}`.replace(/\/$/, '') : '';
    const [addr, setAddr] = useState(() => {
        if (known) return known;
        try {
            return localStorage.getItem(LAN_KEY) || '';
        } catch {
            return '';
        }
    });
    const clean = addr.trim().replace(/\/+$/, '').replace(/\/#.*$/, '');
    const okAddr = /^https?:\/\/[^\s/]+/i.test(clean) && !isLocal(clean.replace(/^https?:\/\//i, '').split(/[:/]/)[0]);
    const link = okAddr ? `${clean}/#/tour` : '';
    const m = link ? qrMatrix(link) : null;
    const save = (v) => {
        setAddr(v);
        try {
            localStorage.setItem(LAN_KEY, v.trim());
        } catch {
            /* private mode */
        }
    };
    const n = m ? m.length : 0;
    return (
        <div data-tour="tour-phone-link" className="mt-5 rounded-2xl border border-line bg-white p-4">
            <div className="flex items-center gap-2 font-semibold">
                <Smartphone className="h-5 w-5 text-brand-700" /> ফোনে খুলুন (একই WiFi-তে)
            </div>
            <p className="mt-1 text-sm text-muted">
                ল্যাপটপে <code className="rounded bg-slate-100 px-1">npm run dev</code> চালালে নিচে <b>Network:</b> ঠিকানা দেখায় (যেমন http://192.168.0.105:5190)। সেটা এখানে বসান — ফোনের ক্যামেরা দিয়ে QR স্ক্যান করলেই ট্যুর খুলবে।
            </p>
            <input
                value={addr}
                onChange={(e) => save(e.target.value)}
                inputMode="url"
                placeholder="http://192.168.0.105:5190"
                aria-label="নেটওয়ার্ক ঠিকানা"
                className="mt-3 h-12 w-full rounded-xl border border-line bg-white px-3 text-[15px] outline-none focus:ring-2 focus:ring-brand-200"
            />
            {addr.trim() && !okAddr && <p className="mt-1 text-xs text-amber-700">localhost ফোন থেকে খোলে না — vite-এর “Network:” লাইনের ঠিকানাটা দিন।</p>}
            {m && (
                <div className="mt-3 flex flex-col items-center gap-2 sm:flex-row sm:items-start sm:gap-4">
                    <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} className="h-52 w-52 shrink-0 rounded-xl bg-white ring-1 ring-line" role="img" aria-label={`QR: ${link}`} shapeRendering="crispEdges">
                        <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="#fff" />
                        {m.flatMap((row, y) => row.map((dark, x) => (dark ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111" /> : null)))}
                    </svg>
                    <div className="min-w-0 text-sm">
                        <div className="break-all font-mono text-xs text-slate-700">{link}</div>
                        <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-muted">
                            <li>ফোন আর ল্যাপটপ একই WiFi-তে থাকতে হবে</li>
                            <li>ক্যামেরা খুলে QR-এর দিকে ধরুন → লিংকে চাপুন</li>
                            <li>না খুললে ল্যাপটপের Windows Firewall-এ Node.js-কে “Private network”-এ অনুমতি দিন</li>
                        </ol>
                    </div>
                </div>
            )}
        </div>
    );
}

function feedbackText(list) {
    const lines = [`NKPharmix ডেমো ট্যুর — ফিডব্যাক (${list.length}টি) · ${new Date().toLocaleString('en-GB')}`, ''];
    list.forEach((f, i) => {
        const a = f.answers || {};
        lines.push(
            `${i + 1}. ${f.title || f.tour} (${f.tour}) — ${new Date(f.at).toLocaleString('en-GB')}`,
            `   কাজে লাগবে: ${USEFUL_BN[a.useful] || '—'} · সহজ: ${a.easy ? `${a.easy}/5` : '—'} · মাসে: ${a.pay == null ? '—' : `৳${a.pay}`} · নিজে করা কাজ: ${(f.tasksDone || []).length}/${f.tasksTotal ?? '—'}`,
        );
        if ((f.tasksDone || []).length) lines.push(`   হয়েছে: ${f.tasksDone.join(', ')}`);
        if (a.note) lines.push(`   মন্তব্য: ${a.note}`);
    });
    return lines.join('\n');
}

export function TourResults() {
    const [list, setList] = useState(loadFeedback);
    const [copied, setCopied] = useState('');
    const text = feedbackText(list);
    const taRef = useRef(null);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied('কপি হয়েছে ✓');
        } catch {
            taRef.current?.select();
            try {
                document.execCommand('copy');
                setCopied('কপি হয়েছে ✓');
            } catch {
                setCopied('নিচের লেখা নিজে সিলেক্ট করে কপি করুন');
            }
        }
        setTimeout(() => setCopied(''), 2500);
    };
    const clear = async () => {
        const ok = await confirmAsk({ title: 'সব ট্যুর-ফিডব্যাক মুছবেন?', body: 'এই ফোনের সব ট্যুর-ফিডব্যাক মুছে যাবে — ফেরত আনা যাবে না। আগে “লেখা হিসেবে কপি” করে নিন।', confirmText: 'হ্যাঁ, মুছুন', tone: 'danger' });
        if (!ok) return;
        saveFeedback([]);
        setList([]);
    };

    const byTour = TOURS.map((t) => {
        const rows = list.filter((f) => f.tour === t.id);
        const easy = rows.map((r) => r.answers?.easy).filter(Boolean);
        return {
            t,
            n: rows.length,
            yes: rows.filter((r) => r.answers?.useful === 'yes').length,
            maybe: rows.filter((r) => r.answers?.useful === 'maybe').length,
            no: rows.filter((r) => r.answers?.useful === 'no').length,
            easy: easy.length ? (easy.reduce((a, b) => a + b, 0) / easy.length).toFixed(1) : '—',
        };
    });

    return (
        <PageShell>
            <Link to="/tour" className="inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-sm text-slate-600 hover:bg-white">
                <ArrowLeft className="h-4 w-4" /> ডেমো ট্যুর
            </Link>
            <h1 className="mt-2 text-2xl font-bold">ট্যুর ফলাফল</h1>
            <p className="text-[15px] text-muted">এই ফোনে সেভ হওয়া {bn(list.length)}টি মতামত।</p>

            <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={copy} disabled={!list.length} className="flex h-12 items-center gap-2 rounded-xl bg-brand-700 px-4 font-semibold text-white disabled:opacity-40">
                    <Copy className="h-5 w-5" /> লেখা হিসেবে কপি
                </button>
                <button onClick={clear} disabled={!list.length} className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-4 font-medium text-rose-600 disabled:opacity-40">
                    <Trash2 className="h-5 w-5" /> সব মুছুন
                </button>
                {copied && <span className="self-center text-sm font-medium text-emerald-700">{copied}</span>}
            </div>

            <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-white">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-muted">
                        <tr>
                            <th className="px-3 py-2">ট্যুর</th>
                            <th className="px-3 py-2">জন</th>
                            <th className="px-3 py-2">হ্যাঁ/হয়তো/না</th>
                            <th className="px-3 py-2">সহজ (গড়)</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                        {byTour.map((r) => (
                            <tr key={r.t.id}>
                                <td className="px-3 py-2 font-medium">{r.t.title}</td>
                                <td className="px-3 py-2 tabular-nums">{r.n}</td>
                                <td className="px-3 py-2 tabular-nums">
                                    {r.yes}/{r.maybe}/{r.no}
                                </td>
                                <td className="px-3 py-2 tabular-nums">{r.easy}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="mt-4 space-y-2">
                {[...list].reverse().map((f, i) => {
                    const a = f.answers || {};
                    return (
                        <div key={`${f.at}-${i}`} className="rounded-2xl border border-line bg-white p-3 text-[15px]">
                            <div className="flex flex-wrap items-center gap-2">
                                <b>{f.title || f.tour}</b>
                                <span className="ml-auto text-xs text-muted">{new Date(f.at).toLocaleString('en-GB')}</span>
                            </div>
                            <div className="mt-1 text-slate-700">
                                কাজে লাগবে: <b>{USEFUL_BN[a.useful] || '—'}</b> · সহজ: <b>{a.easy ? `${bn(a.easy)}/৫` : '—'}</b> · মাসে: <b>{a.pay == null ? '—' : `৳${bn(a.pay)}`}</b>
                            </div>
                            <div className="text-xs text-muted">
                                নিজে করা কাজ {bn((f.tasksDone || []).length)}/{bn(f.tasksTotal ?? 0)}
                                {f.fresh ? ' · নতুন করে শুরু' : ''}
                            </div>
                            {a.note && <p className="mt-1 rounded-xl bg-slate-50 p-2 text-sm">“{a.note}”</p>}
                        </div>
                    );
                })}
                {!list.length && <div className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">এখনো কোনো মতামত নেই</div>}
            </div>

            {list.length > 0 && (
                <label className="mt-4 block">
                    <span className="mb-1 block text-xs text-muted">লেখা হিসেবে (কপি না হলে এখান থেকে সিলেক্ট করুন)</span>
                    <textarea ref={taRef} readOnly value={text} rows={8} className="w-full rounded-xl border border-line bg-white p-3 font-mono text-xs" />
                </label>
            )}
        </PageShell>
    );
}

/* ======================================================================= launchers */

/** Prominent card on /portals. */
export function TourPromo() {
    return (
        <div className="mt-6 overflow-hidden rounded-3xl bg-brand-700 p-5 text-white shadow-lg shadow-brand-900/10" lang="bn">
            <div className="flex items-start gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15">
                    <Compass className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold leading-tight">ডেমো ট্যুর — অ্যাপ নিজেই দেখিয়ে দেবে</h2>
                    <p className="mt-1 text-[15px] text-white/85">ফিল্ড টেস্টে ফোনটা হাতে দিন — ধাপে ধাপে সহজ বাংলায় বলে দেবে কী করতে হবে, শেষে ৩ ট্যাপে মতামত।</p>
                </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
                {TOURS.map((t) => {
                    const Icon = ICONS[t.icon] || Compass;
                    return (
                        <button key={t.id} onClick={() => requestTour(t.id)} className="flex h-11 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/25">
                            <Icon className="h-4 w-4" /> {t.title} <span className="font-normal text-white/75">· {bn(t.minutes)} মি.</span>
                        </button>
                    );
                })}
                <Link to="/tour" className="flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-medium text-white/90 underline-offset-2 hover:underline">
                    সব ট্যুর <ChevronRight className="h-4 w-4" />
                </Link>
            </div>
        </div>
    );
}
