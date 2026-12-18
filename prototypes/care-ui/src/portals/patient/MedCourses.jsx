// Patient: "ওষুধের হিসাব" — how long the bought medicine lasts, one tap to buy more, "এখনো আছে", and
// "অন্য দোকান থেকে কিনেছি" (a shop not on the app — so the days are still right). lib/medCourse.js does the maths.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, FormPopover, Input } from '../../ui/kit';
import MedCourseList from '../../ui/MedCourseList';
import { counterRows, courseRows, refillDue } from '../../lib/medCourse';
import { digits } from '../../lib/format';
import { BuySheet } from './CarePlan';

/** Rows for one prescription, or the refill-due rows of the given members. */
export function usePatientCourses({ rxId, patientIds, phones } = {}) {
    const st = useStore();
    const rows = courseRows(st, { patientIds, all: !!rxId });
    if (rxId) return rows.filter((r) => r.rx.id === rxId && !r.superseded);
    // + a shop's counter reminder on a family phone (paper / spoken prescription) — the app shows it too
    return [...refillDue(rows), ...(phones?.length ? refillDue(counterRows(st, { phones })) : [])];
}

function BoughtElsewhere({ r }) {
    const { pat_addPurchase, L } = useStore();
    const [qty, setQty] = useState('');
    const [where, setWhere] = useState('');
    return (
        <FormPopover
            title={L('অন্য দোকান থেকে কিনেছি', 'Bought from another shop')}
            placement="bottom-end"
            saveText={L('যোগ করুন', 'Add')}
            saveDisabled={!(Number(qty) > 0)}
            onSave={() => {
                pat_addPurchase({ rxId: r.rx.id, idx: r.idx, qty, where: where.trim() || undefined });
                setQty('');
                setWhere('');
            }}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} size="sm" variant="ghost">
                    {L('অন্য দোকান থেকে কিনেছি', 'Bought from another shop')}
                </Button>
            )}
        >
            <p className="mb-2 text-sm">
                <b>{r.name}</b> — {L(`কত ${r.item.unit === 'Capsule' ? 'ক্যাপসুল' : r.item.unit === 'Tablet' ? 'ট্যাবলেট' : r.item.unit || 'টা'} কিনেছেন?`, `How many ${r.item.unit === 'Capsule' ? 'capsules' : r.item.unit === 'Tablet' ? 'tablets' : r.item.unit || 'pieces'} did you buy?`)}
            </p>
            <Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ''))} placeholder={L(`যেমন ${digits(r.item.qty)}`, `e.g. ${digits(r.item.qty)}`)} aria-label={L('কতগুলো', 'How many')} />
            <Input className="mt-2" value={where} onChange={(e) => setWhere(e.target.value)} placeholder={L('কোন দোকান (না দিলেও চলবে)', 'Which shop (optional)')} aria-label={L('কোন দোকান', 'Which shop')} />
            <p className="mt-2 text-xs text-muted">{L('কত দিন চলবে আর কবে শেষ হবে — নিজে হিসাব হবে।', 'How many days it lasts and when it runs out is worked out by itself.')}</p>
        </FormPopover>
    );
}

/** "আগের থেকে ৫টা আছে ধরা হয়েছে · বদলান" — the app's estimate of what was left from the earlier prescription. */
function CarryFix({ r }) {
    const { pat_setCarry, L } = useStore();
    const [qty, setQty] = useState('');
    const unitBn = r.item.unit === 'Capsule' ? L('ক্যাপসুল', 'capsules') : r.item.unit === 'Tablet' ? L('ট্যাবলেট', 'tablets') : r.item.unit || L('টা', 'pieces');
    const have = Math.round(r.carry / (r.per || 1));
    return (
        <FormPopover
            title={L('আগের থেকে হাতে ছিল', 'Left from before')}
            placement="bottom-end"
            saveText={L('ঠিক করুন', 'Fix')}
            saveDisabled={qty === ''}
            onSave={() => (pat_setCarry(r.key, Number(qty) * (r.per || 1)), setQty(''))}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} size="sm" variant="ghost">
                    {L(`আগের থেকে ${digits(have)}টা · বদলান`, `${digits(have)} from before · change`)}
                </Button>
            )}
        >
            <p className="mb-2 text-sm">
                {L('নতুন প্রেসক্রিপশনের দিন আগের', 'On the new prescription day, how many')} <b>{r.name}</b> {L(`কত ${unitBn} হাতে ছিল? (অ্যাপের হিসাব: ${digits(have)}টা)`, `${unitBn} did you have left? (app count: ${digits(have)})`)}
            </p>
            <Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ''))} placeholder={L(`যেমন ${digits(have)}`, `e.g. ${digits(have)}`)} aria-label={L('কতগুলো', 'How many')} />
            <p className="mt-2 text-xs text-muted">{L('কবে শেষ হবে আর কবে আবার কিনতে হবে — নিজে হিসাব হবে।', 'When it runs out and when to buy again is worked out by itself.')}</p>
        </FormPopover>
    );
}

/** The lines with the patient's buttons. compact = home card (refill due only). */
export default function MedCourses({ rows, compact = false, who }) {
    const { pat_snoozeRefill, sales_setRefillStatus, L } = useStore();
    const navigate = useNavigate();
    const [buyFor, setBuyFor] = useState(null); // "আবার কিনুন" → the person's buying plan (or one question), one tap
    return (
        <>
        {buyFor && <BuySheet memberId={buyFor} onClose={() => setBuyFor(null)} />}
        <MedCourseList
            rows={rows}
            showTaken={!compact}
            who={who}
            action={(r) => (
                <>
                    {['ending', 'out', 'not_bought'].includes(r.state) && !r.snoozed && (
                        <Button size="sm" onClick={() => (r.rx && r.patientId ? setBuyFor(r.patientId) : navigate(`/patient/medicines?add=${r.item.medicineId}`))}>
                            <ShoppingBag className="h-4 w-4" /> {r.state === 'not_bought' ? L('কিনুন', 'Buy') : L('আবার কিনুন', 'Buy again')}
                        </Button>
                    )}
                    {['ending', 'out'].includes(r.state) && !r.snoozed && (
                        <Button size="sm" variant="outline" onClick={() => pat_snoozeRefill(r.key, 3)}>
                            {L('এখনো আছে', 'Still have some')}
                        </Button>
                    )}
                    {!compact && r.rx && !['done', 'stopped'].includes(r.state) && <BoughtElsewhere r={r} />}
                    {/* left from the earlier prescription of this medicine — counted on this one; the patient can correct it */}
                    {!compact && r.carry > 0 && r.state !== 'stopped' && <CarryFix r={r} />}
                    {/* a shop will remind (one refill record, app Rx or counter) — the patient can stop it in one tap.
                        A pharmacy chosen in "ওষুধ কেনা" (via plan) is changed there, not here. */}
                    {r.refillWith && !r.refillWith.via && r.state !== 'stopped' && (
                        <span className="inline-flex min-h-9 items-center gap-1 text-xs text-muted">
                            {r.buys.find((b) => !b.pharmacyId || b.pharmacyId === (r.refillWith.to || 'shifa'))?.where || L('দোকান', 'The shop')} {L('শেষ হওয়ার আগে জানাবে', 'will remind you before it runs out')} ·
                            <button type="button" className="font-medium text-brand-700" onClick={() => sales_setRefillStatus(r.refillWith.id, 'off')}>
                                {L('বন্ধ', 'Stop')}
                            </button>
                        </span>
                    )}
                </>
            )}
        />
        </>
    );
}
