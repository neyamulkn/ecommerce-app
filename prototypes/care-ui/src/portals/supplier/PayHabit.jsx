// One-line "টাকা দেওয়ার অভ্যাস" for a shop — shown where credit is decided (taking an order, dispatch, collection).
import { useStore } from '../../mock/store';
import { Badge } from '../../ui/kit';
import { fmtNum } from '../../lib/format';
import { payHabit } from './util';

const DOT = { green: '🟢', amber: '🟡', red: '🔴' };

export default function PayHabit({ outlet, compact = false }) {
    const s = useStore();
    const h = payHabit(s, outlet);
    if (!h) return compact ? null : <span className="text-xs text-muted">{s.L('নতুন দোকান — অভ্যাস জানা নেই', 'New shop — pay habit not known')}</span>;
    // avg ≤ 0 = pays on the delivery day or in advance — "গড়ে -৯ দিনে" read as nonsense (audit 2026-11-25)
    const { L } = s;
    const text = `${h.avg <= 0 ? L('মাল পাওয়ার দিনই বা আগে টাকা দেয়', 'Pays on delivery day or before') : L(`গড়ে ${fmtNum(h.avg)} দিনে টাকা দেয়`, `Pays in ${fmtNum(h.avg)} days on average`)}${h.late ? L(` · ${fmtNum(h.late)} বার দেরি`, ` · late ${fmtNum(h.late)}×`) : ''}${h.bounced ? L(` · চেক ফেরত ${fmtNum(h.bounced)}`, ` · cheque bounced ${fmtNum(h.bounced)}`) : ''}`;
    return compact ? (
        <Badge tone={h.tone}>{DOT[h.tone]} {h.label}</Badge>
    ) : (
        <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
            <Badge tone={h.tone}>{DOT[h.tone]} {h.label}</Badge> <span className="text-muted">{text} {L(`(শর্ত ${fmtNum(h.terms)} দিন)`, `(terms ${fmtNum(h.terms)} days)`)}</span>
        </span>
    );
}
