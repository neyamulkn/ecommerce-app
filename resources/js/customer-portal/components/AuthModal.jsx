import { X } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import { CustomerAuthProvider } from "../context/CustomerAuthContext";
import { AuthModalContext, authModalBackground, isAuthModalPath } from "../lib/authModal";

// What an account gives, in plain words. Text and emoji only, so the panel reads the same at any dialog height.
const BENEFITS = [
    { emoji: "📦", title: "All your orders in one place", text: "Track every order and its delivery status." },
    { emoji: "⚡", title: "Faster checkout", text: "Your addresses and details are filled in for you." },
    { emoji: "❤️", title: "Wishlist", text: "Save products you like and come back to them." },
    { emoji: "💬", title: "Help when you need it", text: "Ask our team from your account." },
];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Sign in / sign up as a dialog over the page the visitor came from (see lib/authModal.js). Form on the left; on wider
 * screens what an account gives, in plain words, on the right. On a phone it rises from the bottom as a sheet.
 */
export default function AuthModal() {
    const location = useLocation();
    const navigate = useNavigate();
    const dialogRef = useRef(null);
    const background = authModalBackground(location);
    const settings = globalThis.__FRONTEND_SETTINGS__?.site_settings || {};
    const siteName = settings.site_name || "our site";
    // The dialog stays hidden until its form has drawn (AuthShell calls markReady), so it never opens on a loading
    // state and then jumps in height; the backdrop fades in meanwhile. A slow form still shows after a moment.
    const [ready, setReady] = useState(false);
    const [shown, setShown] = useState(false);
    const [slow, setSlow] = useState(false);
    const markReady = useCallback(() => setReady(true), []);

    const close = useCallback(() => {
        const page = background || { pathname: "/" };
        navigate(`${page.pathname}${page.search || ""}${page.hash || ""}`, { replace: true });
    }, [background, navigate]);

    useEffect(() => {
        const frame = window.requestAnimationFrame(() => setShown(true));
        const spinner = window.setTimeout(() => setSlow(true), 400);
        const fallback = window.setTimeout(markReady, 1500);

        return () => {
            window.cancelAnimationFrame(frame);
            window.clearTimeout(spinner);
            window.clearTimeout(fallback);
        };
    }, [markReady]);

    const context = useMemo(() => ({ close, markReady }), [close, markReady]);

    // Page scrolling stops while the dialog is open. The scrollbar's room is kept, so the page underneath does not
    // slide sideways when the scrollbar goes away.
    useEffect(() => {
        const root = document.documentElement;
        const { overflow } = document.body.style;
        const { scrollbarGutter } = root.style;
        const previousFocus = document.activeElement;
        root.style.scrollbarGutter = "stable";
        document.body.style.overflow = "hidden";

        return () => {
            document.body.style.overflow = overflow;
            root.style.scrollbarGutter = scrollbarGutter;
            previousFocus?.focus?.({ preventScroll: true });
        };
    }, []);

    // First field on each step (sign in, sign up, password help) gets the focus.
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return undefined;
        const timer = window.setTimeout(() => {
            const field = dialog.querySelector('input:not([type="hidden"]):not([type="checkbox"])');
            (field || dialog).focus({ preventScroll: true });
        }, 60);

        return () => window.clearTimeout(timer);
    }, [location.pathname]);

    // Links between the auth pages ("Create an account", "Forgot password?") stay in the dialog.
    const onClickCapture = (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const anchor = event.target.closest?.("a[href]");
        if (!anchor || (anchor.target && anchor.target !== "_self")) return;
        const url = new URL(anchor.href, window.location.origin);
        if (url.origin !== window.location.origin || !isAuthModalPath(url.pathname)) return;

        event.preventDefault();
        navigate(`${url.pathname}${url.search}${url.hash}`, { state: { authBackground: background } });
    };

    const onKeyDown = (event) => {
        if (event.key === "Escape") {
            event.stopPropagation();
            close();
            return;
        }
        if (event.key !== "Tab") return;

        const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)].filter((item) => item.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };

    return (
        <AuthModalContext.Provider value={context}>
            <div className="customer-portal auth-modal fixed inset-0 z-[1200] flex items-end justify-center sm:items-center sm:p-6">
                <div
                    className={`auth-modal__backdrop absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] transition-opacity duration-300 ease-out motion-reduce:transition-none ${shown ? "opacity-100" : "opacity-0"}`}
                    onClick={close}
                    aria-hidden="true"
                />
                {slow && !ready ? (
                    <span className="pointer-events-none absolute left-1/2 top-1/2 -ml-4 -mt-4 h-8 w-8 animate-spin rounded-full border-[3px] border-white/30 border-t-white" aria-hidden="true" />
                ) : null}
                <div
                    ref={dialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="auth-modal-title"
                    tabIndex={-1}
                    onKeyDown={onKeyDown}
                    onClickCapture={onClickCapture}
                    aria-busy={!ready}
                    className={`auth-modal__dialog relative flex max-h-[94svh] w-full max-w-[820px] overflow-hidden rounded-t-[28px] bg-white shadow-2xl outline-none transition-[opacity,transform] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none sm:max-h-[min(760px,calc(100svh-48px))] sm:rounded-[28px] ${
                        ready ? "translate-y-0 opacity-100 sm:scale-100" : "pointer-events-none translate-y-full opacity-0 sm:translate-y-3 sm:scale-[0.98]"
                    }`}
                >
                    <div className="auth-modal__form flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin] px-5 pb-8 pt-7 sm:px-10 sm:pb-10 sm:pt-10">
                        <span className="auth-modal__grip mx-auto mb-5 block h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden="true" />
                        <CustomerAuthProvider>
                            <Suspense fallback={<FormLoading />}>
                                <Outlet />
                            </Suspense>
                        </CustomerAuthProvider>
                    </div>

                    <aside className="auth-modal__aside hidden w-[380px] shrink-0 flex-col justify-center gap-6 border-l border-slate-100 bg-blue-50/60 px-8 py-10 md:flex">
                        <div>
                            <ShopLoop />
                            <p className="mt-5 text-xl font-bold leading-snug text-slate-950">Why have a {siteName} account?</p>
                            <p className="mt-1.5 text-sm leading-6 text-slate-500">One sign in for everything you buy with us.</p>
                        </div>

                        <ul className="space-y-4">
                            {BENEFITS.map(({ emoji, title, text }) => (
                                <li key={title} className="flex gap-3.5">
                                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-lg shadow-sm ring-1 ring-slate-100" aria-hidden="true">
                                        {emoji}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-semibold text-slate-900">{title}</span>
                                        <span className="block text-[13px] leading-5 text-slate-500">{text}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>

                        <p className="flex items-center gap-2 border-t border-slate-200/70 pt-5 text-xs text-slate-500">
                            <span aria-hidden="true">🔒</span> Your details are kept private and secure.
                        </p>
                    </aside>

                    <button
                        type="button"
                        onClick={close}
                        aria-label="Close"
                        className="auth-modal__close absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-slate-600 shadow-sm ring-1 ring-slate-200 transition hover:bg-white hover:text-slate-950"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </AuthModalContext.Provider>
    );
}

/**
 * A small looping shopping scene: a bag bobs, a tag swings and sparkles twinkle. Plain SVG with SMIL animation, so it
 * stays sharp and light; it holds still for visitors who ask for less motion.
 */
function ShopLoop() {
    const [still] = useState(() => Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches));

    return (
        <svg viewBox="0 0 220 150" className="h-auto w-[220px] text-blue-600" role="presentation" aria-hidden="true">
            <circle cx="110" cy="78" r="62" fill="currentColor" opacity="0.07" />

            <g>
                <path d="M84 58h52l6 66H78Z" fill="#ffffff" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                <path d="M96 66V54a14 14 0 0 1 28 0v12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M92 92h36" stroke="currentColor" strokeWidth="1.5" opacity="0.25" />
                {still ? null : <animateTransform attributeName="transform" type="translate" values="0 0;0 -5;0 0" dur="2.4s" repeatCount="indefinite" />}
            </g>

            <g transform="translate(150 70)">
                <g>
                    <path d="M0 0h18l8 10-8 10H0Z" fill="currentColor" />
                    <circle cx="5" cy="10" r="2.5" fill="#ffffff" />
                    {still ? null : <animateTransform attributeName="transform" type="rotate" values="-8 0 10;8 0 10;-8 0 10" dur="3s" repeatCount="indefinite" />}
                </g>
            </g>

            {[[40, 46], [176, 40], [52, 118]].map(([x, y], index) => (
                <path key={index} d={`M${x} ${y - 6}l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z`} fill="currentColor" opacity="0.5">
                    {still ? null : <animate attributeName="opacity" values="0.15;0.6;0.15" dur={`${2 + index * 0.6}s`} repeatCount="indefinite" />}
                </path>
            ))}
        </svg>
    );
}

function FormLoading() {
    return (
        <div className="space-y-4" aria-hidden="true">
            <div className="h-4 w-24 animate-pulse rounded-full bg-slate-100" />
            <div className="h-8 w-3/4 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-11 animate-pulse rounded-full bg-slate-100" />
        </div>
    );
}
