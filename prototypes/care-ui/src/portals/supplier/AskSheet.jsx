// শর্ট লিস্ট — "নেই, লিখে রাখি". A shop asked on the phone / at the counter and I could not give it (no order).
// Name only is enough; shop and how much are optional. Below: what is on the list now (one "বাদ" each).
// Where it goes by itself: catalog medicine → "মাল তুলুন" red box (needFromCompany) · not my catalog → ক্যাটালগ page ·
// the shop orders it → off the list · it arrives in the godown → "এসেছে" on that shop's order screen.
// Other one-tap doors: অর্ডার নিন (search finds nothing) and a pasted message's "ক্যাটালগে নেই" line.

import { useState } from 'react';
import { ClipboardList, X } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Field, Input, Modal, Select } from '../../ui/kit';
import ComboPick from '../../ui/ComboPick';
import { searchMeds } from '../../lib/search';
import { fmtDate, fmtQty, unitName, digits } from '../../lib/format';
import { openAsks } from '../../mock/slices/supplierTrade';
import { orgAccess, shopsInScope } from '../../mock/slices/orgStaff';

export default function AskSheet({ open, onClose }) {
    const s = useStore();
    const { L } = s;
    const acc = orgAccess(s, 'supplier');
    const book = shopsInScope(s, acc);
    const [pick, setPick] = useState(null); // { medicineId | null, name }
    const [outletId, setOutletId] = useState('');
    const [qty, setQty] = useState('');
    if (!open) return null;
    const m = pick?.medicineId ? s.medicineById(pick.medicineId) : null;
    const list = openAsks(s);
    const save = () => {
        s.sup_addAsk({ medicineId: pick.medicineId, name: pick.name, outletId: outletId || null, qty: parseFloat(qty) || null, unit: m?.pack[0].unit, by: acc.member?.name || 'Office' });
        setPick(null);
        setQty('');
    };
    return (
        <Modal
            open
            onClose={onClose}
            title={L('নেই — লিখে রাখি', 'Out of stock — note it')}
            footer={
                <Button size="lg" className="w-full" disabled={!pick?.name} onClick={save}>
                    <ClipboardList className="h-4 w-4" /> {L('শর্ট লিস্টে রাখুন', 'Add to short list')}
                </Button>
            }
        >
            <div className="space-y-3">
                <Field label={L('কোন ওষুধ', 'Medicine')}>
                    <ComboPick
                        value={pick?.name || ''}
                        options={(t) => (t.trim() ? searchMeds(s.medicines, t, { limit: 12 }) : []).map((x) => ({ value: x.id, label: x.brand, sub: [x.generic, x.company].filter(Boolean).join(' · ') }))}
                        onPick={(v, o) => setPick(o ? { medicineId: Number(o.value), name: o.label } : { medicineId: null, name: String(v).trim() })}
                        placeholder={L('নাম লিখুন — যেমন Monas 10', 'Type a name — e.g. Monas 10')}
                        customHint={L('লিস্টে নেই — এই নামেই রাখুন', 'Not in list — keep this name')}
                        autoFocus
                    />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                    <Field label={L('কোন দোকান (ঐচ্ছিক)', 'Shop (optional)')}>
                        <Select value={outletId} onChange={(e) => setOutletId(e.target.value)}>
                            <option value="">{L('জানা নেই', 'Not known')}</option>
                            {book.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={`${L('কত (ঐচ্ছিক)', 'Qty (optional)')}${m ? ` · ${unitName(m.pack[0].unit)}` : ''}`}>
                        <Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, ''))} placeholder="—" />
                    </Field>
                </div>

                {list.length > 0 && (
                    <div className="border-t border-line pt-3">
                        <div className="mb-1.5 text-sm font-medium">{L(`এখন শর্ট লিস্টে · ${digits(list.length)}টা`, `On short list now · ${digits(list.length)}`)}</div>
                        <ul className="space-y-1.5">
                            {list.map((a) => (
                                <li key={a.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                                    <span className="min-w-0 flex-1">
                                        <b>{a.name}</b>
                                        {a.qty ? ` · ${fmtQty(a.qty, a.unit)}` : ''}
                                        <span className="block truncate text-xs text-muted">
                                            {(s.supplierOutletBook || []).find((o) => o.id === a.outletId)?.name || L('দোকান জানা নেই', 'Shop not known')} · {fmtDate(a.at)}
                                        </span>
                                    </span>
                                    {a.status === 'arrived' && <Badge tone="green">{L('এসেছে — জানান', 'Arrived — tell shop')}</Badge>}
                                    {!a.medicineId && <Badge tone="slate">{L('লিস্টে নেই', 'Not in list')}</Badge>}
                                    {a.demo && <Badge tone="violet">{L('নমুনা', 'Sample')}</Badge>}
                                    <button type="button" onClick={() => s.sup_closeAsks([a.id], L(`${a.name} শর্ট লিস্ট থেকে বাদ`, `${a.name} removed from short list`))} aria-label={L(`${a.name} বাদ দিন`, `Remove ${a.name}`)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-white hover:text-rose-600">
                                        <X className="h-4 w-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </Modal>
    );
}
