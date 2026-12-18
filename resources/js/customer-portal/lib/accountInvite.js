/**
 * Links in our emails (e.g. "View your order") open an order page and carry the customer's email in the
 * fragment (#email=...), which never reaches a server or its logs. A guest who is not signed in lands on sign in /
 * sign up with that email filled in, and comes back to the order afterwards — also after confirming their email
 * from another tab, which is why the page to return to is remembered on this device for a while.
 */
const RETURN_KEY = "customerPortal.returnAfterVerify";
const RETURN_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export const inviteEmail = (hash = window.location.hash) => {
    const email = new URLSearchParams(String(hash || "").replace(/^#/, "")).get("email") || "";
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
};

export const inviteHash = (email) => (email ? `#email=${encodeURIComponent(email)}` : "");

export const rememberReturnPath = (path) => {
    if (!path?.startsWith("/account")) return;
    try {
        window.localStorage.setItem(RETURN_KEY, JSON.stringify({ path, at: Date.now() }));
    } catch {
        // Storage blocked: the customer just lands on their account instead.
    }
};

export const takeReturnPath = () => {
    try {
        const saved = JSON.parse(window.localStorage.getItem(RETURN_KEY) || "null");
        window.localStorage.removeItem(RETURN_KEY);
        return saved && Date.now() - saved.at < RETURN_TTL_MS ? saved.path : null;
    } catch {
        return null;
    }
};
