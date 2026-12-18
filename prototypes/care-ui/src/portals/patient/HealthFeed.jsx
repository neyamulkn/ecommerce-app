// The community line under the patient's home (ux-audit 2026-11-19: home = today's medicines, SOS, next visit — the
// 3 posts + composer made it 5–6 screens). Now: one line to the area's health news (the same /community, also the
// bottom bar's middle tab) + an urgent blood need nearby, because that one can't wait for someone to open the feed.

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Droplet, ChevronRight, MessagesSquare } from 'lucide-react';
import { useStore } from '../../mock/store';
import { who, bn, until } from '../community/lib';
import { ME } from './common';

const KEY = `pt:${ME}`;

/** `bloodOnly` (patient home): just an urgent blood request nearby — the feed itself lives in the কমিউনিটি tab. */
export default function HealthFeed({ bloodOnly = false }) {
    const st = useStore();
    const { com_setMe } = st;
    useEffect(() => {
        if (st.com_me !== KEY) com_setMe(KEY, true); // the community identity follows the portal you're in
    }, [st.com_me, com_setMe]);

    const area = who(KEY, st).area;
    const near = (a = '') => a && (a === area || a.split(',')[0].split(' ')[0] === area.split(' ')[0]);
    const blood = (st.com_blood || []).filter((b) => b.status === 'open' && near(b.area)).slice(0, 1);
    if (bloodOnly && !blood.length) return null;
    return (
        <section aria-label={st.L('এলাকার স্বাস্থ্য খবর', 'Health news near you')}className="space-y-2 lg:col-span-2">
            {blood.map((b) => (
                <Link key={b.id} to="/community/blood" className="press flex items-center gap-3 rounded-2xl bg-rose-50 p-3.5 ring-1 ring-rose-200 dark:bg-rose-950/40">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose-600 text-white"><Droplet className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-rose-900 dark:text-rose-200">{st.L(`${b.group} রক্ত লাগবে · ${bn(b.bags)} ব্যাগ`, `${b.group} blood needed · ${bn(b.bags)} bags`)}</span>
                        <span className="block truncate text-sm text-rose-800 dark:text-rose-300">{b.hospital} · {until(b.needBy)}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-rose-700 dark:text-rose-300">{st.L('দিতে পারি', 'I can give')}</span>
                </Link>
            ))}
            {!bloodOnly && <Link to="/community?as=pt" className="press flex min-h-14 items-center gap-3 rounded-2xl bg-white px-4 ring-1 ring-line">
                <MessagesSquare className="h-5 w-5 text-brand-700" />
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium">{st.L('এলাকার স্বাস্থ্য খবর', 'Health news near you')}</span>
                    <span className="block truncate text-xs text-muted">{st.L('ডাক্তারের টিপস, প্রশ্নোত্তর', 'Doctor tips, questions and answers')} — {area}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300" />
            </Link>}
        </section>
    );
}
