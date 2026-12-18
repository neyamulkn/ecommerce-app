// Which AI model answers (Admin → AI ব্যবস্থাপনা → প্রোভাইডার). Owner 2026-11-17: Admin can turn any provider on at any
// time; when one runs out (monthly budget used, provider limit, or it stops answering) the next one in the order takes
// over by itself and Admin is told. People in the portals never see model names — only "আজ বাকি N".
//
// Real build: `ai_providers` (id, name, models JSON per task, order, enabled, monthly_budget, key_ref → server vault,
// status ok|limit|down, last_error) + `ai_provider_events` (at, from, to, reason). The AI gateway (App\Modules\AI\
// LlmRouter) picks per request: first enabled provider for the task whose budget is not used up and status ok; on a
// 429 / 5xx / timeout it marks it and retries the next one once. The key itself never leaves the vault.

export const AI_TASKS = { chat: 'চ্যাট ও আলাপ', summary: 'সারাংশ', vision: 'ছবি / রিপোর্ট পড়া', ocr: 'প্রেসক্রিপশন স্ক্যান' };

// demo numbers (নমুনা) — used / budget in taka for this month
const DEFAULTS = {
    ai1: { order: 1, tasks: ['chat', 'summary', 'vision'], budget: 15000, used: 9240, keyLast4: '7Qa2', status: 'ok' },
    ai2: { order: 2, tasks: ['chat', 'summary'], budget: 6000, used: 410, keyLast4: 'm91X', status: 'ok' },
    ai4: { order: 3, tasks: ['chat', 'vision'], budget: 4000, used: 0, keyLast4: '', status: 'ok' },
    ai3: { order: 4, tasks: ['ocr'], budget: 3000, used: 1180, keyLast4: 'Vx08', status: 'ok' },
};
const GEMINI = { id: 'ai4', name: 'Google Gemini', use: 'বিকল্প — চ্যাট ও ছবি', model: 'gemini (flash tier)', on: false, primary: false };

/** Providers with their settings, in order (saved demo states from before get the defaults). */
export function providerRows(st) {
    const list = [...(st.adm_aiProviders || [])];
    if (!list.some((p) => p.id === 'ai4')) list.push(GEMINI);
    return list.map((p) => ({ ...DEFAULTS[p.id], ...p })).sort((a, b) => (a.order || 9) - (b.order || 9));
}

export const isUsable = (p, autoSwitch = true) => p.on && p.status !== 'down' && (!autoSwitch || (p.used || 0) < (p.budget || Infinity)) && (p.keyLast4 || p.id === 'ai3');

/** The provider answering this task right now (null = nobody — AI pauses, the software keeps working). */
export function activeFor(st, task = 'chat') {
    const auto = st.adm_aiRouting?.autoSwitch !== false;
    return providerRows(st).find((p) => p.tasks?.includes(task) && isUsable(p, auto)) || null;
}
