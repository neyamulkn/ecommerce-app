import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Users, Phone, Bell } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Field, Input, Segmented, Select } from '../../ui/kit';
import { Avatar, ME, PtFormDrawer, bnDigits, usePatient } from './common';
import { planOf } from '../../lib/planList';
import { CarePlanRow } from './CarePlan';

const RELATIONS = ['ছেলে', 'মেয়ে', 'বাবা', 'মা', 'স্বামী', 'স্ত্রী', 'ভাই', 'বোন', 'অন্যান্য'];
// shown in English only; the saved relation stays the Bangla word
const RELATION_EN = { ছেলে: 'Son', মেয়ে: 'Daughter', বাবা: 'Father', মা: 'Mother', স্বামী: 'Husband', স্ত্রী: 'Wife', ভাই: 'Brother', বোন: 'Sister', অন্যান্য: 'Other' };
const empty = { name: '', relation: 'মেয়ে', age: '', sex: 'F', allergies: '', chronic: '', ownPhone: '' };

export default function Family() {
    const st = useStore();
    const { pat_saveMember, pat_setMember, appointments, pat_vaccines, L } = st;
    // family size by plan (Admin → রোগী plan); people already added always stay
    const famLimit = planOf(st, 'patient', st.pat_membership || 'free')?.family;
    const famHave = (st.patients || []).find((p) => p.id === ME)?.family?.length || 0;
    const famFull = !!famLimit && famHave >= famLimit;
    const { members, active, rxList, relation } = usePatient();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const [form, setForm] = useState(null);

    useEffect(() => {
        if (params.get('add') === '1') {
            if (!famFull) setForm(empty);
            setParams({}, { replace: true });
        }
    }, [params, setParams]);

    const edit = (m) => setForm({ id: m.id, name: m.name, relation: m.relation, age: String(m.age), sex: m.sex, allergies: (m.allergies || []).join(', '), chronic: (m.chronic || []).join(', '), ownPhone: m.ownPhone || '' });
    const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
    const phoneBad = !!form?.ownPhone && form.ownPhone.replace(/\D/g, '').length !== 11;
    const save = () => {
        if (!form.name.trim() || !form.age || phoneBad) return false;
        const id = pat_saveMember({ ...(form.id ? { id: form.id } : {}), name: form.name.trim(), relation: form.relation, age: Number(form.age), sex: form.sex, allergies: list(form.allergies), chronic: list(form.chronic), ownPhone: form.ownPhone.replace(/\D/g, '') });
        if (!id) return false; // over the plan's family size (the store said why)
        if (!form.id) pat_setMember(id);
        setForm(null);
    };

    return (
        <div className="space-y-3">
            <HowItWorks
                id="patient-family"
                steps={[
                    { icon: Users, t: L('সদস্য যোগ করুন', 'Add a member') },
                    { icon: Phone, t: L('ওঁর ফোন (ইচ্ছা হলে)', 'Their phone (if you like)') },
                    { icon: Bell, t: L('ডোজ বাদ গেলে খবর', 'News when a dose is missed') },
                ]}
                note={L('নিজের ফোন না থাকলেও চলে — রিমাইন্ডার আপনার ফোনে আসে · ওঁর ফোনে SMS Plus প্ল্যানে', 'No phone of their own is fine — reminders come to your phone · to their phone on the SMS Plus plan')}
            />
            <Card className="flex items-center gap-3 bg-brand-50 p-3 text-sm text-brand-900">
                <Users className="h-5 w-5 shrink-0" /> {L('এক অ্যাকাউন্টে পরিবারের সবার প্রেসক্রিপশন, রিমাইন্ডার, টিকা ও রিপোর্ট।', 'The whole family’s prescriptions, reminders, vaccines and reports in one account.')}
            </Card>
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
            {members.map((m) => (
                <Card key={m.id} className={active.id === m.id ? 'p-3 ring-2 ring-brand-500' : 'p-3'}>
                    <div className="flex items-start gap-3">
                        <Avatar person={m} size="lg" />
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold">{m.name}</div>
                            <div className="text-sm text-muted">{L(relation(m), RELATION_EN[relation(m)] || relation(m))} · {L(`${bnDigits(m.age)} বছর`, `${bnDigits(m.age)} years`)} · {m.sex === 'F' ? L('মহিলা', 'Female') : L('পুরুষ', 'Male')}</div>
                            <div className="mt-1 flex flex-wrap gap-1">
                                {(m.chronic || []).map((c) => <Badge key={c} tone="amber">{c}</Badge>)}
                                {(m.allergies || []).map((c) => <Badge key={c} tone="red">{L('অ্যালার্জি', 'Allergy')}: {c}</Badge>)}
                            </div>
                            <div className="mt-1 text-xs text-muted">
                                {L(`${bnDigits(rxList.filter((r) => r.patientId === m.id).length)}টি প্রেসক্রিপশন · ${bnDigits(appointments.filter((a) => a.patientId === m.id).length)}টি সিরিয়াল · ${bnDigits(pat_vaccines.filter((v) => v.patientId === m.id && v.status === 'due').length)}টি টিকা বাকি`, `${bnDigits(rxList.filter((r) => r.patientId === m.id).length)} prescriptions · ${bnDigits(appointments.filter((a) => a.patientId === m.id).length)} serials · ${bnDigits(pat_vaccines.filter((v) => v.patientId === m.id && v.status === 'due').length)} vaccines due`)}
                            </div>
                        </div>
                        {m.id !== ME && (
                            <button onClick={() => edit(m)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100" aria-label={L(`${m.name}-এর তথ্য বদলান`, `Edit ${m.name}'s details`)}>
                                <Pencil className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                    <CarePlanRow memberId={m.id} className="mt-3" />
                    <Button
                        variant={active.id === m.id ? 'soft' : 'outline'}
                        className="mt-3 w-full"
                        onClick={() => {
                            pat_setMember(m.id);
                            navigate('/patient');
                        }}
                    >
                        {active.id === m.id ? L('এখন দেখছেন — হোমে যান', 'Viewing now — go home') : L('এঁর জন্য দেখুন', 'View for this person')}
                    </Button>
                </Card>
            ))}
            </div>
            {famFull ? (
                <Card className="bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
                    {L(`এই প্ল্যানে পরিবারের ${bnDigits(famLimit)} জন যোগ করা যায় — আগে যোগ করা সবাই থাকবেন।`, `This plan allows ${bnDigits(famLimit)} family members — everyone added before stays.`)} <b>Care</b> {L('নিলে ৫ জন পর্যন্ত।', 'allows up to 5.')}
                    <Button className="mt-2 w-full" variant="outline" onClick={() => navigate('/patient/me')}>
                        {L('প্ল্যান দেখুন', 'See plans')}
                    </Button>
                </Card>
            ) : (
                <Button data-tour="fam-add" className="w-full" size="lg" onClick={() => setForm(empty)}>
                    <Plus className="h-5 w-5" /> {L('সদস্য যোগ করুন', 'Add a member')}
                </Button>
            )}

            <PtFormDrawer
                open={!!form}
                onClose={() => setForm(null)}
                title={form?.id ? L('সদস্যের তথ্য', 'Member details') : L('নতুন সদস্য', 'New member')}
                saveText={L('সেভ করুন', 'Save')}
                saveDisabled={!form?.name?.trim() || !form?.age || phoneBad}
                dirty={!!form && !form.id && !!(form.name.trim() || form.age || form.allergies || form.chronic)}
                onSave={save}
            >
                {form && (
                    <div className="space-y-3">
                        <Field label={L('নাম', 'Name')}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={L('যেমন: রাইসা', 'e.g. Raisa')} /></Field>
                        <div className="grid grid-cols-2 gap-2">
                            <Field label={L('সম্পর্ক', 'Relation')}>
                                <Select value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })}>
                                    {RELATIONS.map((r) => <option key={r} value={r}>{L(r, RELATION_EN[r])}</option>)}
                                </Select>
                            </Field>
                            <Field label={L('বয়স', 'Age')}><Input inputMode="numeric" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value.replace(/\D/g, '') })} /></Field>
                        </div>
                        <Segmented value={form.sex} onChange={(v) => setForm({ ...form, sex: v })} options={[{ value: 'F', label: L('মহিলা', 'Female') }, { value: 'M', label: L('পুরুষ', 'Male') }]} />
                        <Field label={L('অ্যালার্জি (কমা দিয়ে)', 'Allergies (with commas)')}><Input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder={L('যেমন: পেনিসিলিন', 'e.g. Penicillin')} /></Field>
                        <Field label={L('দীর্ঘমেয়াদি রোগ (কমা দিয়ে)', 'Long-term illness (with commas)')}><Input value={form.chronic} onChange={(e) => setForm({ ...form, chronic: e.target.value })} placeholder={L('যেমন: হাঁপানি, ডায়াবেটিস', 'e.g. Asthma, Diabetes')} /></Field>
                        <Field label={L('ওঁর নিজের ফোন (না থাকলে খালি রাখুন)', 'Their own phone (leave empty if none)')} hint={phoneBad ? L('১১ অঙ্কের নম্বর দিন (01XXXXXXXXX)', 'Give an 11-digit number (01XXXXXXXXX)') : L('দিলে ওষুধের সময় ওঁর ফোনে SMS দেওয়া যাবে', 'If given, medicine-time SMS can go to their phone')}>
                            <Input inputMode="tel" value={form.ownPhone} onChange={(e) => setForm({ ...form, ownPhone: e.target.value.replace(/[^\d\- ]/g, '') })} placeholder="01XXXXXXXXX" />
                        </Field>
                        {/* no OTP gate (practical rule): one notice SMS to the member's own phone, they can say STOP */}
                        {!!form.ownPhone && !phoneBad && <p className="text-xs text-muted">{L('ওঁর ফোনে একটা SMS যাবে: আপনি ওঁকে পরিবারের লিস্টে যোগ করেছেন — না চাইলে STOP।', 'One SMS goes to their phone: you added them to your family list — they can reply STOP.')}</p>}
                    </div>
                )}
            </PtFormDrawer>
        </div>
    );
}
