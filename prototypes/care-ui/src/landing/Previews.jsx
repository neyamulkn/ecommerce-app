// Owner: Agent L. Static mini mocks of each portal's main screen, drawn with real UI blocks (no images).
// Numbers are sample values — the frame is decorative (aria-hidden in PhoneFrame).

import { Store, Stethoscope, HeartPulse, Truck, Sprout, Bell, Clock, Wallet, TrendingUp, ShoppingCart, Pill, Search, Users, Repeat, Send, ChartColumn, CircleCheck, GraduationCap, FlaskConical, Handshake, FileText, Star, MapPin, Plus } from 'lucide-react';
import { cx } from '../lib/format';
import { useT } from './parts';

function Bar({ icon: Icon, title, sub }) {
    return (
        <div className="flex items-center gap-2 bg-brand-700 px-3 py-2.5 text-white">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/15"><Icon className="h-4 w-4" /></span>
            <div className="min-w-0 leading-tight">
                <div className="truncate text-[13px] font-semibold">{title}</div>
                <div className="truncate text-[10px] text-brand-100">{sub}</div>
            </div>
        </div>
    );
}

function Tile({ label, value, tone = 'text-ink', icon: Icon }) {
    return (
        <div className="rounded-xl border border-line bg-white p-2">
            <div className="flex items-center justify-between text-[10px] text-muted">{label}{Icon && <Icon className="h-3 w-3" />}</div>
            <div className={cx('mt-0.5 text-[15px] font-bold tabular-nums', tone)}>{value}</div>
        </div>
    );
}

function Row({ title, sub, right, tone = 'bg-brand-50 text-brand-700', icon: Icon = Pill }) {
    return (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2">
            <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', tone)}><Icon className="h-3.5 w-3.5" /></span>
            <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[11px] font-semibold">{title}</div>
                <div className="truncate text-[10px] text-muted">{sub}</div>
            </div>
            {right && <div className="shrink-0 text-[11px] font-semibold">{right}</div>}
        </div>
    );
}

const Label = ({ children }) => <div className="px-0.5 pt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{children}</div>;

function Nav({ items }) {
    return (
        <div className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t border-line bg-white py-1.5">
            {items.map(([Icon, label, on]) => (
                <div key={label} className={cx('flex flex-col items-center gap-0.5 text-[9px]', on ? 'font-semibold text-brand-700' : 'text-slate-400')}>
                    <Icon className="h-4 w-4" /> {label}
                </div>
            ))}
        </div>
    );
}

export default function PortalPreview({ role }) {
    const { L } = useT();
    const body = {
        pharmacy: (
            <>
                <Bar icon={Store} title="Shifa Pharmacy" sub={L('আজ · মিরপুর ১০', 'Today · Mirpur 10')} />
                <div className="space-y-2 p-2.5">
                    <div className="grid grid-cols-2 gap-2">
                        <Tile label={L('আজকের বিক্রি', 'Sales today')} value="৳18,450" icon={ShoppingCart} />
                        <Tile label={L('আজকের লাভ', 'Profit today')} value="৳2,960" tone="text-emerald-700" icon={TrendingUp} />
                        <Tile label={L('বাকি', 'Dues')} value="৳7,200" tone="text-amber-700" icon={Wallet} />
                        <Tile label={L('ক্যাশ মিলেছে', 'Cash match')} value="✓" tone="text-emerald-700" />
                    </div>
                    <Label>{L('আজ যা দেখবেন', 'Needs attention')}</Label>
                    <Row icon={Clock} tone="bg-rose-50 text-rose-700" title="Monas 10 — 18 Tablet" sub={L('২২ দিনে মেয়াদ শেষ · সাপ্লায়ারকে ফেরত', 'Expires in 22 days · return to supplier')} />
                    <Row icon={Bell} tone="bg-amber-50 text-amber-700" title="Azithrocin 500" sub={L('স্টক নেই · ৩ জন চেয়েছে', 'Out of stock · asked 3 times')} right={<span className="text-brand-700">{L('অর্ডার', 'Order')}</span>} />
                    <Row icon={Wallet} title="Rokeya Begum" sub={L('বাকি ৳1,250 · SMS পাঠান', 'Due ৳1,250 · send SMS')} />
                    <div className="mt-1 flex h-9 items-center justify-center gap-1 rounded-xl bg-brand-700 text-[12px] font-semibold text-white"><ShoppingCart className="h-3.5 w-3.5" /> {L('নতুন বিক্রি', 'New sale')}</div>
                </div>
                <Nav items={[[Store, L('হোম', 'Home'), true], [ShoppingCart, 'POS'], [Pill, L('স্টক', 'Stock')], [Users, L('কাস্টমার', 'Customers')]]} />
            </>
        ),
        doctor: (
            <>
                <Bar icon={Stethoscope} title="Dr. Mahmudul Hasan" sub={L('মেডিসিন · আজকের চেম্বার', 'Medicine · today’s chamber')} />
                <div className="space-y-2 p-2.5">
                    <div className="grid grid-cols-3 gap-2">
                        <Tile label={L('সিরিয়াল', 'Serials')} value="14" />
                        <Tile label={L('ফলো-আপ', 'Follow-up')} value="5" tone="text-brand-700" />
                        <Tile label="Rx" value="9" />
                    </div>
                    <Label>{L('এখন', 'Now')}</Label>
                    <Row icon={Users} title={L('#৭ আবদুল করিম, ৫৮', '#7 Abdul Karim, 58')} sub={L('প্রেশার · আগের Rx আছে', 'BP · previous Rx on file')} right={<span className="text-brand-700">Rx</span>} />
                    <Row icon={Repeat} tone="bg-sky-50 text-sky-700" title={L('ফলো-আপ বাকি', 'Follow-up due')} sub={L('রোকেয়া বেগম · ডায়াবেটিস', 'Rokeya Begum · diabetes')} />
                    <Row icon={CircleCheck} tone="bg-emerald-50 text-emerald-700" title="RX-7Q2K" sub={L('ফার্মেসি ওষুধ দিয়েছে · ১টা বাকি', 'Dispensed · 1 item not bought')} />
                    <div className="mt-1 flex h-9 items-center justify-center rounded-xl bg-brand-700 text-[12px] font-semibold text-white">{L('নতুন প্রেসক্রিপশন', 'New prescription')}</div>
                </div>
                <Nav items={[[Stethoscope, L('হোম', 'Home'), true], [Users, L('রোগী', 'Patients')], [Repeat, L('ফলো-আপ', 'Follow-up')], [Clock, L('সময়', 'Schedule')]]} />
            </>
        ),
        patient: (
            <>
                <Bar icon={HeartPulse} title={L('সুপ্রভাত, নাসরিন', 'Good morning, Nasrin')} sub={L('পরিবার: ৪ জন', 'Family: 4 members')} />
                <div className="space-y-2 p-2.5">
                    <div className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-2.5 text-[11px] text-slate-400"><Search className="h-3.5 w-3.5" /> {L('ওষুধ খুঁজুন…', 'Find medicine…')}</div>
                    <Label>{L('আজকের ডোজ', 'Today’s doses')}</Label>
                    <Row icon={Bell} title={L('সকাল ৮:০০ · Comet 500', '8:00 AM · Comet 500')} sub={L('বাবা · খাবারের পরে', 'Father · after food')} right={<span className="text-emerald-700">✓</span>} />
                    <Row icon={Bell} title={L('দুপুর ২:০০ · Seclo 20', '2:00 PM · Seclo 20')} sub={L('আমি · খাবারের আগে', 'Me · before food')} right={<span className="text-brand-700">{L('খেয়েছি', 'Taken')}</span>} />
                    <Row icon={Clock} tone="bg-amber-50 text-amber-700" title={L('Bislol 2.5 শেষ হবে ৩ দিনে', 'Bislol 2.5 runs out in 3 days')} sub={L('Lakeside Pharma-তে আছে · ১.৬ কিমি', 'At Lakeside Pharma · 1.6 km')} right={<span className="text-brand-700">{L('অর্ডার', 'Order')}</span>} />
                    <Row icon={Stethoscope} tone="bg-sky-50 text-sky-700" title={L('ফলো-আপ: শনিবার', 'Follow-up: Saturday')} sub="Dr. Mahmudul Hasan" />
                </div>
                <Nav items={[[HeartPulse, L('হোম', 'Home'), true], [Pill, L('ওষুধ', 'Medicine')], [Bell, L('রিমাইন্ডার', 'Reminders')], [Stethoscope, L('ডাক্তার', 'Doctors')]]} />
            </>
        ),
        supplier: (
            <>
                <Bar icon={Truck} title="Rahman Medicine Distribution" sub={L('মিরপুর জোন', 'Mirpur zone')} />
                <div className="space-y-2 p-2.5">
                    <div className="grid grid-cols-2 gap-2">
                        <Tile label={L('নতুন অর্ডার', 'New orders')} value="11" />
                        <Tile label={L('কালেকশন বাকি', 'To collect')} value="৳64k" tone="text-amber-700" />
                    </div>
                    <Label>{L('চাহিদা ফিড', 'Demand feed')}</Label>
                    <Row icon={Bell} tone="bg-rose-50 text-rose-700" title="Azithrocin 500 — 4 Box" sub={L('Shifa Pharmacy · আজই দরকার', 'Shifa Pharmacy · needed today')} right={<span className="text-brand-700">{L('অফার', 'Offer')}</span>} />
                    <Row icon={ChartColumn} title={L('Napa Extra চাহিদা ↑ ২৪%', 'Napa Extra demand ↑ 24%')} sub={L('মিরপুর ১০–১১ · এই সপ্তাহ', 'Mirpur 10–11 · this week')} />
                    <Row icon={Truck} tone="bg-emerald-50 text-emerald-700" title="PO-2311" sub={L('ডেলিভারি হয়েছে · রিসিভ কনফার্ম', 'Delivered · receipt confirmed')} right="৳18,200" />
                </div>
                <Nav items={[[Truck, L('হোম', 'Home'), true], [Bell, L('চাহিদা', 'Demand')], [Send, L('অর্ডার', 'Orders')], [Wallet, L('হিসাব', 'Finance')]]} />
            </>
        ),
        rural: (
            <>
                <Bar icon={Sprout} title="Md. Abdur Rahim" sub={L('Healthcare Provider · মিঠাপুকুর', 'Healthcare Provider · Mithapukur')} />
                <div className="space-y-2 p-2.5">
                    <div className="grid grid-cols-3 gap-2">
                        <Tile label={L('আজ রোগী', 'Patients')} value="22" />
                        <Tile label={L('রেফার', 'Referred')} value="2" tone="text-brand-700" />
                        <Tile label={L('শেখা', 'Learning')} value="60%" />
                    </div>
                    <Label>{L('বিশেষজ্ঞের উত্তর', 'Specialist replies')}</Label>
                    <Row icon={Stethoscope} tone="bg-sky-50 text-sky-700" title={L('শিশু, ৬ বছর — ৩ দিন জ্বর', 'Child, 6 — fever 3 days')} sub={L('Dr. Nusrat Jahan পরামর্শ দিয়েছেন', 'Dr. Nusrat Jahan replied')} right={<span className="text-brand-700">{L('দেখুন', 'View')}</span>} />
                    <Row icon={Users} title={L('রহিমা খাতুন — ফলো-আপ', 'Rahima Khatun — follow-up')} sub={L('শহর থেকে ফিরেছেন · আজ', 'Back from town · today')} />
                    <Row icon={GraduationCap} tone="bg-emerald-50 text-emerald-700" title={L('কোর্স: শিশুর ডায়রিয়া', 'Course: child diarrhoea')} sub={L('৪টার মধ্যে ৩টা পাঠ শেষ', '3 of 4 lessons done')} />
                    <div className="mt-1 flex h-9 items-center justify-center rounded-xl bg-brand-700 text-[12px] font-semibold text-white">{L('বিশেষজ্ঞকে জিজ্ঞেস করুন', 'Ask a specialist')}</div>
                </div>
                <Nav items={[[Sprout, L('হোম', 'Home'), true], [Users, L('রোগী', 'Patients')], [Stethoscope, L('বিশেষজ্ঞ', 'Specialists')], [GraduationCap, L('শেখা', 'Learn')]]} />
            </>
        ),
        lab: (
            <>
                <Bar icon={FlaskConical} title="Popular Diagnostic" sub={L('ল্যাব · মিরপুর ১০', 'Lab · Mirpur 10')} />
                <div className="space-y-2 p-2.5">
                    <div className="grid grid-cols-3 gap-2">
                        <Tile label={L('আজ বুকিং', 'Bookings')} value="18" />
                        <Tile label={L('বাসায়', 'Home')} value="5" tone="text-brand-700" />
                        <Tile label={L('রিভিউ', 'Rating')} value="4.8" tone="text-amber-700" />
                    </div>
                    <Label>{L('নতুন বুকিং', 'New bookings')}</Label>
                    <Row icon={Store} title="FBS + HbA1c" sub={L('ফার্মেসি: শিফা ফার্মেসি · মরিয়ম', 'Pharmacy: Shifa Pharmacy · Moriom')} right={<span className="text-brand-700">{L('গ্রহণ', 'Accept')}</span>} />
                    <Row icon={MapPin} tone="bg-sky-50 text-sky-700" title="CBC · Lipid profile" sub={L('বাসা থেকে নমুনা · সকাল ৯টা', 'Home collection · 9 am')} />
                    <Row icon={FileText} tone="bg-emerald-50 text-emerald-700" title={L('রিপোর্ট পাঠানো হয়েছে', 'Report sent')} sub={L('রোগীর অ্যাপে · ১০ মিনিট আগে', 'In the patient app · 10 min ago')} right={<span className="text-emerald-700">✓</span>} />
                    <div className="mt-1 flex h-9 items-center justify-center rounded-xl bg-brand-700 text-[12px] font-semibold text-white">{L('রিপোর্ট দিন', 'Send report')}</div>
                </div>
                <Nav items={[[FlaskConical, L('হোম', 'Home'), true], [Bell, L('বুকিং', 'Bookings')], [Star, L('রিভিউ', 'Reviews')], [Wallet, L('হিসাব', 'Statement')]]} />
            </>
        ),
        partner: (
            <>
                <Bar icon={Handshake} title="Mizanur Rahman" sub={L('পার্টনার · রংপুর সদর', 'Partner · Rangpur Sadar')} />
                <div className="space-y-2 p-2.5">
                    <div className="grid grid-cols-2 gap-2">
                        <Tile label={L('এই মাসের কমিশন', 'This month')} value="৳1,050" tone="text-emerald-700" icon={Wallet} />
                        <Tile label={L('চালু দোকান', 'Live shops')} value="12" icon={Store} />
                    </div>
                    <Label>{L('আজকের ভিজিট', 'Today’s visits')}</Label>
                    <Row icon={Store} title="Shapla Pharmacy" sub={L('ডেমো দেখানো হয়েছে · ট্রায়াল চালু', 'Demo done · trial started')} right={<span className="text-brand-700">{L('সেটআপ', 'Setup')}</span>} />
                    <Row icon={Clock} tone="bg-amber-50 text-amber-700" title="Maa Medicine Corner" sub={L('আজ বিকেল ৪টা · আবার যাবেন', 'Today 4 pm · revisit')} />
                    <Row icon={CircleCheck} tone="bg-emerald-50 text-emerald-700" title={L('কমিশন অনুমোদিত', 'Commission approved')} sub={L('বগুড়া হেলথ ফার্মেসি · প্রথম মাসের ৩০%', 'Bogura Health Pharmacy · 30% of first month')} right="৳150" />
                    <div className="mt-1 flex h-9 items-center justify-center gap-1 rounded-xl bg-brand-700 text-[12px] font-semibold text-white"><Plus className="h-3.5 w-3.5" /> {L('নতুন লিড', 'New lead')}</div>
                </div>
                <Nav items={[[Handshake, L('হোম', 'Home'), true], [Users, L('লিড', 'Leads')], [Store, L('দোকান', 'Shops')], [Wallet, L('কমিশন', 'Earnings')]]} />
            </>
        ),
    };
    return <div className="relative h-full">{body[role]}</div>;
}
