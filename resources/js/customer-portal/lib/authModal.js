import { createContext, useContext } from "react";

/**
 * Sign in, sign up and password help can open as a dialog over the page the visitor is on. A link opts in by carrying
 * the page underneath in its history state (`authModalLink`); the routes then keep drawing that page and put the
 * auth page on top. Without that state the same addresses are ordinary full pages, so other themes and shared links
 * are unaffected.
 */
export const AUTH_MODAL_PATHS = ["/login", "/register", "/forgot-password"];

export const isAuthModalPath = (pathname) => AUTH_MODAL_PATHS.includes(pathname);

const pagePath = (location) => `${location.pathname}${location.search || ""}${location.hash || ""}`;

/** The page to keep under the dialog, when this location is an auth page opened as a dialog. */
export const authModalBackground = (location) => {
    const background = location?.state?.authBackground;

    return background?.pathname && isAuthModalPath(location.pathname) && !isAuthModalPath(background.pathname)
        ? background
        : null;
};

/**
 * `to` and `state` for a link that opens `path` as a dialog over `location`. After signing in the visitor comes back
 * to the same page (`from`).
 */
export const authModalLink = (path, location) => {
    const background = authModalBackground(location)
        || { pathname: location.pathname, search: location.search || "", hash: location.hash || "" };

    return {
        to: `${path}?from=${encodeURIComponent(pagePath(background))}`,
        state: { authBackground: background },
    };
};

/** History state that keeps the dialog open when an auth page sends the visitor to another auth page. */
export const keepAuthModal = (location, state = {}) => {
    const background = authModalBackground(location);

    return background ? { ...state, authBackground: background } : state;
};

export const AuthModalContext = createContext(null);

/** `{ close }` inside the dialog, null on a full page. */
export const useAuthModal = () => useContext(AuthModalContext);
