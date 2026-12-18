// Admin → AI → পাতা অনুযায়ী (owner 2026-11-18, step 4): which pages offer the ✨ page questions (lib/ai/pages.js), and
// the chats that need a person — the AI said "জানি না", someone asked for a person, or it was a danger sign.
// Questions themselves stay in code (they are tied to each page's data), so Admin only switches a page on / off.

import { AlertTriangle, LifeBuoy, ShieldAlert } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Card, SectionTitle } from '../../ui/kit';
import { fmtDate, fmtNum } from '../../lib/format';
import { PAGE_AI } from '../../lib/ai/pages';
import { Toggle } from './common';

const PORTAL_BN = { pharmacy: 'ফার্মেসি', patient: 'রোগী', doctor: 'ডাক্তার', supplier: 'সাপ্লায়ার' };

export default function AiPages() {
    const st = useStore();
    const off = st.adm_aiPages || {};
    const groups = [...new Set(PAGE_AI.map((p) => p.portal))];
    const need = (st.ai_sessions || [])
        .map((s) => {
            const unknown = s.messages.filter((m) => m.unknown).length;
            const why = s.level === 'red' ? 'danger' : s.handoff ? 'human' : unknown ? 'unknown' : null;
            return why ? { s, why, unknown } : null;
        })
        .filter(Boolean)
        .sort((a, b) => String(b.s.updatedAt).localeCompare(String(a.s.updatedAt)));
    const WHY = { danger: { icon: ShieldAlert, tone: 'red', bn: 'বিপদের লক্ষণ' }, human: { icon: LifeBuoy, tone: 'amber', bn: 'মানুষ চেয়েছেন' }, unknown: { icon: AlertTriangle, tone: 'slate', bn: 'AI জানত না' } };
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
                <SectionTitle>কোন পাতায় ✨ প্রশ্ন দেখাবে</SectionTitle>
                <p className="text-xs text-muted">চালু থাকলে ✨ চাপলে AI সেই পাতা চিনে তার প্রশ্ন দেখায় (উত্তর সাইটের তথ্য থেকে)। বন্ধ করলে সাধারণ AI খোলে। প্রশ্নগুলো পাতার তথ্যের সাথে বাঁধা, তাই কোডে থাকে।</p>
                {groups.map((g) => (
                    <div key={g} className="mt-3">
                        <div className="mb-1 text-xs font-semibold text-muted">{PORTAL_BN[g] || g}</div>
                        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                            {PAGE_AI.filter((p) => p.portal === g).map((p) => (
                                <li key={p.key} className="flex items-center gap-3 px-3 py-2">
                                    <span className="min-w-0 flex-1 text-sm">
                                        <b>{p.bn}</b>
                                        <span className="block truncate text-xs text-muted">{p.asks ? p.asks.join(' · ') : { report: 'রিপোর্ট বোঝানো খোলে', doctor: 'ডাক্তার খোঁজা খোলে', health: 'অসুখ নিয়ে কথা খোলে' }[p.topic]}</span>
                                    </span>
                                    <Toggle on={off[p.key] !== false} onChange={(v) => st.adm_setAiPage(p.key, v)} label={p.bn} />
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </Card>
            <Card className="p-4">
                <SectionTitle>যেসব আলাপে মানুষ লাগবে ({fmtNum(need.length)})</SectionTitle>
                <p className="text-xs text-muted">AI উত্তর জানত না, কেউ "মানুষের সাথে কথা" চেয়েছেন, বা বিপদের লক্ষণ এসেছে। মানুষ চাইলে সাপোর্টে টিকিটও খোলে।</p>
                {need.length ? (
                    <ul className="mt-2 divide-y divide-line">
                        {need.slice(0, 20).map(({ s, why, unknown }) => {
                            const w = WHY[why];
                            const q = [...s.messages].reverse().find((m) => m.role === 'user')?.text || s.title || '—';
                            return (
                                <li key={s.id} className="flex items-start gap-2 py-2 text-sm">
                                    <w.icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate">{q}</span>
                                        <span className="text-xs text-muted">
                                            {PORTAL_BN[s.portal] || s.portal} · {fmtDate(s.updatedAt)}
                                            {unknown > 1 ? ` · ${fmtNum(unknown)} বার "জানি না"` : ''}
                                            {s.handoff ? ` · টিকিট ${s.handoff}` : ''}
                                            {s.demo ? ' · নমুনা' : ''}
                                        </span>
                                    </span>
                                    <Badge tone={w.tone}>{w.bn}</Badge>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="mt-2 text-sm text-muted">এখন কিছু নেই।</p>
                )}
            </Card>
        </div>
    );
}
