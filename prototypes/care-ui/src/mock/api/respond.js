// Response envelopes exactly as the Laravel API returns them (RULES/API_RULES.md): success / error / paginated.

import { normalize, scoreText } from '../../lib/search';

export const ok = (data, message = 'Data retrieved successfully.') => ({ success: true, message, data });

export const fail = (message, errors = {}, status = 422) => ({ success: false, message, errors, status });

export const notFound = (what = 'Item') => fail(`${what} not found.`, {}, 404);

/** Laravel-style page: ?page=&per_page= (max 100). */
export function paginate(list, query = {}, message = 'Data retrieved successfully.') {
    const per = Math.min(100, Math.max(1, Number(query.per_page) || 20));
    const total = list.length;
    const last = Math.max(1, Math.ceil(total / per));
    const page = Math.min(last, Math.max(1, Number(query.page) || 1));
    return { success: true, message, data: list.slice((page - 1) * per, page * per), meta: { current_page: page, last_page: last, per_page: per, total } };
}

/**
 * Does the search text match this row? Same rules as the app's own search (lib/search.js): case, spaces, Bangla ↔ English
 * digits, Bangla ↔ Latin sound ("নাপা" = napa, "প্যারাসিটামোল" = প্যারাসিটামল) and small typos.
 * The whole text may match one field ("paracetamol 500" alias); otherwise EVERY word must match some field
 * ("Napa 500" → "Napa" + "500"). Real build: the same rule in the Laravel search (word AND, field OR).
 */
export const matches = (q, ...fields) => {
    const text = String(q ?? '').trim();
    if (!text) return true;
    const list = fields.filter((f) => f != null && f !== '').map(String);
    if (list.some((f) => scoreText(text, f) > 0)) return true;
    const words = normalize(text).split(' ').filter(Boolean);
    return words.length > 1 && words.every((w) => list.some((f) => scoreText(w, f) > 0));
};
