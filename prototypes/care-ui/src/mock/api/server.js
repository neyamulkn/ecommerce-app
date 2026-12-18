// The demo "server" behind src/core/api/axios.js and apiFetch.js. Takes method + endpoint (+ query / body) and answers
// from ./routes.js after a short network-like delay. Real build: Laravel answers the same endpoints.

import { matchRoute } from './routes';
import { db } from './db';

// No artificial delay (the demo must feel fast). To test loading states: localStorage.setItem('demo-slow', '1').
const slow = () => {
    try {
        return localStorage.getItem('demo-slow') === '1';
    } catch {
        return false;
    }
};

/** Returns { status, body } — body is the API JSON (success / message / data / meta | errors). */
export async function handle(method, endpoint, { params, data } = {}) {
    const [path, search = ''] = String(endpoint).split('?');
    const query = { ...Object.fromEntries(new URLSearchParams(search)), ...(params || {}) };
    if (slow()) await new Promise((r) => setTimeout(r, 600));
    const hit = matchRoute(method, path);
    if (!hit) return { status: 404, body: { success: false, message: `No demo endpoint for ${method} ${path} — add it in src/mock/api/routes.js`, errors: {} } };
    const body = await hit.route.handler({ params: hit.params, query, body: data, db: db() });
    return { status: body.success ? 200 : body.status || 422, body };
}
