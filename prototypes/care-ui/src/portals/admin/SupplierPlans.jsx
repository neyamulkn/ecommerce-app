// Admin → ফি ও প্ল্যান → "সাপ্লায়ারের প্ল্যান": the owner arranges the 3 supplier plans by MENU / FEATURE.
//   (price, people and monthly limit per plan → the plan editor in PortalPlans.jsx)
//   2. Every supplier menu item (+ in-page extras like "খোলা সুযোগ") → from which plan it opens (sup_planFeatures).
//      Daily work and everything a pharmacy relies on (SUPPLIER_DAILY) is fixed to every plan and cannot be moved —
//      so a pharmacy on Pro never loses a benefit because its supplier is on Starter.
// Changes apply at once to every supplier: upgrade opens, downgrade hides the extra; no data is ever removed.
// Real build: supplier_plans + supplier_plan_features (docs/backend/changes-2026-11-17.md §4).

import { Lock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Card, SectionTitle } from '../../ui/kit';
import { cx } from '../../lib/format';
import { SUPPLIER_DAILY, SUPPLIER_FEATURES, flatMenu } from '../../mock/slices/supplierOps';
import { planListOf } from '../../lib/planList';
import { supplierMenu } from '../supplier/menu';
import { Note } from './common';

const num = (v) => Math.max(0, Number(String(v).replace(/[^\d]/g, '')) || 0);

export default function SupplierPlans() {
    const st = useStore();
    const { sup_planFeatures = {}, sup_setPlanFeature, notify } = st;
    const plans = planListOf(st, 'supplier'); // Admin's list — any number of plans, smallest first
    const firstId = plans[0]?.id;
    // menu items (once each) + extras that live inside a page
    const seen = new Set();
    const rows = [
        ...flatMenu(supplierMenu).filter((m) => !seen.has(m.key) && seen.add(m.key)),
        ...Object.keys(SUPPLIER_FEATURES)
            .filter((k) => !seen.has(k))
            .map((k) => ({ key: k, bn: SUPPLIER_FEATURES[k], parent: 'পাতার ভেতরে' })),
    ];
    const pick = (key, plan) => {
        sup_setPlanFeature(key, plan === firstId ? undefined : plan);
        notify(`${rows.find((r) => r.key === key)?.bn}: ${plan === firstId ? 'সব প্ল্যানে' : `${plans.find((p) => p.id === plan)?.name} থেকে`}`);
    };

    return (
        <div className="space-y-4">
            <Note>কোন প্ল্যানে কোন মেনু খুলবে — এখানে বাছুন। রোজের কাজ আর ফার্মেসি যা ব্যবহার করে (অর্ডার, রিস্টক, দাবি-ফেরত, মেসেজ, ক্যাটালগ…) সব প্ল্যানে আটকানো — যাতে প্রো ফার্মেসি কখনো সাপ্লায়ারের ছোট প্ল্যানের কারণে সুবিধা না হারায়। বদল সাথে সাথে সব সাপ্লায়ারে; কারো হিসাব মোছে না।</Note>

            <Card className="p-4">
                <SectionTitle>কোন মেনু কোন প্ল্যান থেকে</SectionTitle>
                <ul className="divide-y divide-line">
                    {rows.map((r) => {
                        const fixed = SUPPLIER_DAILY.includes(r.key);
                        const cur = plans.some((p) => p.id === sup_planFeatures[r.key]) ? sup_planFeatures[r.key] : firstId;
                        return (
                            <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                <span className="min-w-0 text-sm">
                                    {r.parent && <span className="text-xs text-muted">{r.parent} › </span>}
                                    {r.bn}
                                </span>
                                {fixed ? (
                                    <Badge tone="green">
                                        <Lock className="h-3 w-3" /> সব প্ল্যানে
                                    </Badge>
                                ) : (
                                    <div className="flex gap-1" role="radiogroup" aria-label={`${r.bn} — কোন প্ল্যান থেকে`}>
                                        {plans.map(({ id: k, name }) => (
                                            <button key={k} type="button" role="radio" aria-checked={cur === k} onClick={() => cur !== k && pick(r.key, k)} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', cur === k ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                                                {k === firstId ? 'সব প্ল্যানে' : `${name} থেকে`}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </Card>
        </div>
    );
}
