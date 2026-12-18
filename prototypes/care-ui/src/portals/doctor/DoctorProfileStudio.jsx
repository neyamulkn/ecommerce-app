// "আমার প্রোফাইল — কে কী দেখে" for a doctor (owner 2026-11-25) — the same studio as pharmacy / supplier
// (ui/ProfileStudio.jsx, lib/profile.js PROFILES.doctor). Audiences: রোগী ও সবাই (/d/:id + ডাক্তার খুঁজুন) · ফার্মেসি
// (ডাক্তার নেটওয়ার্ক) · অন্য ডাক্তার (refer). The doctor's own mobile starts hidden from the public; fees and reviews are
// always shown (booking needs the fee; reviews stay honest). "অনলাইনে রোগী দেখেন" = the same switch as সময় ও ফি.
// Opened from the doctor's প্রোফাইল page.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ExternalLink, Eye, PhoneCall, Star, Stethoscope } from 'lucide-react';
import { useDoc } from './lib';
import { Badge, Button, Drawer } from '../../ui/kit';
import ProfileStudio from '../../ui/ProfileStudio';
import { doctorAutoServices, doctorKey, servicesOf } from '../../lib/profile';
import { takesOnline, chamberFeeRange } from '../../lib/booking';
import { currentJobs, jobLine } from '../../lib/doctorProfile';
import { SPECIALTY_BN } from '../../lib/careEngine';
import { digits, taka } from '../../lib/format';

export function DoctorProfileStudio({ initialAudience = 'public' }) {
    const { me, isProvider, doc_updateDoctor, L, ...st } = useDoc();
    const key = doctorKey(me.id);
    const online = takesOnline(me);
    const auto = doctorAutoServices(me, online);
    const services = servicesOf(st, key, auto);
    const serialPhone = (me.chambers || []).find((c) => c.serialPhone)?.serialPhone;
    const fee = chamberFeeRange(me)?.min ?? me.fees?.video;

    const preview = (aud, isSeen) => (
        <div className="space-y-2 text-sm">
            <div className="flex items-start gap-2">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700">
                    <Stethoscope className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                    <div className="flex items-center gap-1 font-semibold">
                        {me.name} {me.verified && <BadgeCheck className="h-4 w-4 text-sky-600" />}
                    </div>
                    <div className="text-xs text-muted">
                        {me.degrees} · {SPECIALTY_BN[me.specialty] || me.specialty}
                        {me.bmdc ? ` · BMDC ${me.bmdc}` : ''}
                    </div>
                    {isSeen('jobs') && currentJobs(me).map((j, i) => <div key={i} className="text-xs">{L('বর্তমানে', 'Currently')}: {jobLine(j)}</div>)}
                </div>
            </div>
            {aud === 'public' && isProvider && <p className="text-xs text-amber-800">{L('পল্লী চিকিৎসক — রোগীর “ডাক্তার খুঁজুন”-এ আসেন না; চেম্বারের রোগী আর ফার্মেসি দেখে।', 'Village doctor — not shown in the patient’s “Find a doctor”; chamber patients and pharmacies see this.')}</p>}
            <div className="flex flex-wrap gap-1.5 text-xs">
                {isSeen('experience') && <Badge>{L(`${digits(me.experience, 'bn')} বছরের অভিজ্ঞতা`, `${me.experience} years experience`)}</Badge>}
                {aud === 'public' && me.rating && (me.reviews || 0) >= 5 && (
                    <Badge tone="amber">
                        <Star className="h-3 w-3" /> {L(`${digits(me.rating, 'bn')} · ${digits(me.reviews, 'bn')} জন`, `${me.rating} · ${me.reviews} reviews`)}
                    </Badge>
                )}
                {aud === 'public' && fee != null && <Badge tone="green">{L(`ফি ${taka(fee)} থেকে`, `Fee from ${taka(fee)}`)}</Badge>}
                {aud === 'public' && <Badge tone={online ? 'blue' : 'slate'}>{online ? L('অনলাইনেও দেখেন', 'Also sees online') : L('শুধু চেম্বারে', 'Chamber only')}</Badge>}
            </div>
            {services.length > 0 && (
                <div className="flex flex-wrap gap-1">
                    {services.map((x) => (
                        <span key={x} className="rounded-lg bg-white px-2 py-0.5 text-xs ring-1 ring-line">
                            {x}
                        </span>
                    ))}
                </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {aud === 'public' && serialPhone && (isSeen('chamberPhone') ? <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 ring-1 ring-line"><PhoneCall className="h-3 w-3" /> {L('সিরিয়াল', 'Serial')}: {serialPhone}</span> : <span className="text-muted">{L('চেম্বারের নম্বর দেখায় না', 'Chamber number hidden')}</span>)}
                {isSeen('mobile') ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 ring-1 ring-line">
                        <PhoneCall className="h-3 w-3" /> {L('নিজের মোবাইল', 'Own mobile')}: {me.phone}
                    </span>
                ) : (
                    <span className="text-muted">{L('নিজের মোবাইল দেখায় না', 'Own mobile hidden')}</span>
                )}
            </div>
            {aud === 'public' && !isProvider && (
                <Link to={`/d/${me.id}`} target="_blank" className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-brand-700">
                    {L('পুরো পাতা খুলে দেখুন', 'Open the full page')} <ExternalLink className="h-3.5 w-3.5" />
                </Link>
            )}
        </div>
    );

    return (
        <ProfileStudio
            portal="doctor"
            ownerKey={key}
            auto={auto}
            initialAudience={initialAudience}
            preview={preview}
            linked={{
                online: {
                    kind: 'switch',
                    value: !me.onlineOff && !!(me.chambers || []).some((c) => c.online || /^online$/i.test(c.name || '')),
                    set: (v) => doc_updateDoctor(me.id, { onlineOff: !v }, v ? L('অনলাইনে রোগী দেখা চালু', 'Online consults on') : L('অনলাইন বন্ধ — রোগীরা শুধু চেম্বারে সিরিয়াল নেবেন', 'Online off — patients book the chamber only')),
                    hint: L('সময় ও ফি-এর “অনলাইনেও রোগী দেখি” — একই সুইচ', 'Same switch as “I also see patients online” in Hours & fees'),
                },
            }}
        />
    );
}

/** The card on the doctor's প্রোফাইল page: one line + the studio in a wide drawer. */
export function DoctorProfileStudioCard() {
    const { L } = useDoc();
    const [open, setOpen] = useState(false);
    return (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-line">
            <Eye className="h-5 w-5 shrink-0 text-brand-700" />
            <div className="min-w-0 flex-1">
                <div className="font-semibold">{L('আমার প্রোফাইল — কে কী দেখে', 'My profile — who sees what')}</div>
                <div className="text-xs text-muted">{L('রোগী, ফার্মেসি আর অন্য ডাক্তার কী দেখে — নিজের মোবাইল, কর্মস্থল লুকানো, আপনার সার্ভিস', 'What patients, pharmacies and other doctors see — own mobile, hidden workplace, your services')}</div>
            </div>
            <Button variant="outline" onClick={() => setOpen(true)}>
                {L('খুলুন ও ঠিক করুন', 'Open and edit')}
            </Button>
            <Drawer open={open} onClose={() => setOpen(false)} title={L('আমার প্রোফাইল — কে কী দেখে', 'My profile — who sees what')} wide>
                {open && <DoctorProfileStudio />}
            </Drawer>
        </div>
    );
}
