// Pharmacy seats (owner 2026-11-17): a plan says how many people may sign in (Admin → plan → "কত জন"; empty = no limit).
// Counted: staff rows that are active or invited (the owner too). Over the limit on a downgrade the owner picks who stays;
// the rest are "প্ল্যানের কারণে বন্ধ" (status 'paused', pausedByPlan) — their sales, attendance and salary stay; a bigger
// plan brings them back by itself. Adding staff beyond the limit is refused with the plan that allows more.
import { planOf, planListOf } from './planList';

/** Outlets (shops + warehouses) a plan allows — Admin's number; null = no limit. */
export const outletLimitOf = (s, planId = s.stk_plan?.current || 'starter') => planOf(s, 'pharmacy', planId)?.outlets || null;
export const seatUsers = (s) => (s.stk_staff || []).filter((u) => u.status === 'active' || u.status === 'invited');
export const seatLimit = (s, planId = s.stk_plan?.current || 'starter') => planOf(s, 'pharmacy', planId)?.users || null;
/** { used, limit, left, full, planName, next: the smallest bigger plan that has room for one more } */
export function seatsOf(s) {
    const used = seatUsers(s).length;
    const limit = seatLimit(s);
    const list = planListOf(s, 'pharmacy');
    const cur = list.findIndex((p) => p.id === (s.stk_plan?.current || 'starter'));
    const next = list.slice(cur + 1).find((p) => !p.users || p.users > used);
    return { used, limit, left: limit ? Math.max(0, limit - used) : null, full: !!limit && used >= limit, planName: list[cur]?.name, next };
}
