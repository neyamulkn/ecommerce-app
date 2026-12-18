// Trial over (owner 2026-11-17): the shop drops to the first plan, but nobody is cut off by surprise —
// all people and outlets keep working for GRACE_DAYS while the owner decides: take the trial plan, or stay small and
// pick who / which outlet stays. Only the owner sees the card (home + Settings → প্ল্যান).

import { useState } from 'react';
import { Crown } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, confirmAsk } from '../../ui/kit';
import { fmtNum, taka } from '../../lib/format';
import { planOf } from '../../lib/planList';
import { planPrice } from '../../mock/slices/fees';
import { accessOf } from '../../mock/slices/session';
import PlanDownPicker, { overOf } from './PlanDownPicker';

export const GRACE_DAYS = 7;
export const graceLeft = (p) => (p?.trialEndedAt ? Math.max(0, GRACE_DAYS - Math.floor((Date.now() - new Date(p.trialEndedAt).getTime()) / 864e5)) : null);

export default function TrialEndCard({ className }) {
    const st = useStore();
    const { stk_plan: p = {}, stk_setPlan } = st;
    const [pick, setPick] = useState(false);
    if (!p.trialEndedAt || !['owner', 'co_owner'].includes(accessOf(st).role)) return null;
    const from = planOf(st, 'pharmacy', p.trialFrom);
    const now = planOf(st, 'pharmacy', p.current);
    const over = overOf(st, p.current);
    const left = graceLeft(p);
    const take = async () => {
        const ok = await confirmAsk({ title: `${from?.name} নেবেন — ${taka(planPrice(st, `pharmacy_${p.trialFrom}`))}/মাস?`, body: 'ট্রায়ালে যা যা ছিল সব আগের মতো চলবে। (ডেমো — আসল অ্যাপে bKash / Nagad / কার্ডে পেমেন্টের পর চালু)', confirmText: 'হ্যাঁ, নিন' });
        if (ok) stk_setPlan(p.trialFrom);
    };
    const stay = () => (over.people || over.outlets ? setPick(true) : stk_setPlan(p.current));
    return (
        <Card className={`border-amber-300 bg-amber-50 p-4 text-amber-950 ${className || ''}`}>
            <div className="flex items-center gap-2 font-semibold">
                <Crown className="h-4 w-4" /> {from?.name} ট্রায়াল শেষ — এখন {now?.name}
            </div>
            <p className="mt-1 text-sm">
                {over.people || over.outlets
                    ? `আপনার দোকানে ${fmtNum((st.stk_staff || []).filter((u) => u.status === 'active' || u.status === 'invited').length)} জন${over.outlets ? `, ${fmtNum((st.stk_outlets || []).filter((o) => !o.paused).length)}টা আউটলেট` : ''}; ${now?.name}-এ ${over.people ? `${fmtNum(over.people)} জন` : ''}${over.people && over.outlets ? ', ' : ''}${over.outlets ? `${fmtNum(over.outlets)}টা আউটলেট` : ''}। `
                    : ''}
                {fmtNum(left)} দিনের মধ্যে বাছুন — তার আগে সবাই আর সব আউটলেট আগের মতো কাজ করবেন। কোনো হিসাব মুছবে না।
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button onClick={take}>
                    {from?.name} নিন · {taka(planPrice(st, `pharmacy_${p.trialFrom}`))}/মাস
                </Button>
                <Button variant="outline" className="bg-white" onClick={stay}>
                    {now?.name}-এই থাকুন{over.people || over.outlets ? ' — কী থাকবে বাছুন' : ''}
                </Button>
            </div>
            {pick && <PlanDownPicker pick={{ id: p.current, name: now?.name, closes: [] }} onClose={() => setPick(false)} onDone={(k) => (stk_setPlan(p.current, k), setPick(false))} />}
        </Card>
    );
}
