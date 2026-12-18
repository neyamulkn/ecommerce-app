// "কেয়ার হেল্পার — শীঘ্রই" interest card (docs/growth-marketplace.md §5). Phase 3 services come from NK Point Services;
// here we only collect interest ("আগ্রহী হলে নম্বর দিন") into gr_interest — admin sees the list on the dashboard.

import { useState } from 'react';
import { Ambulance, HeartHandshake, Hospital, Syringe, TestTube } from 'lucide-react';
import { Field, FormPopover, Input } from '../ui/kit';
import { cx } from '../lib/format';
import { HELPER_SERVICES } from '../mock/slices/growth';
import { Kicker, useT } from './parts';

const ICON = { escort: Hospital, nurse: Syringe, ambulance: Ambulance, sample: TestTube };

export default function CareHelperTeaser() {
    const { L, gr_addInterest } = useT();
    const blank = { name: '', phone: '', area: '', services: [] };
    const [f, setF] = useState(blank);
    const toggle = (k) => setF((x) => ({ ...x, services: x.services.includes(k) ? x.services.filter((s) => s !== k) : [...x.services, k] }));
    return (
        <section id="care-helper" aria-labelledby="care-helper-h" className="border-t border-line/70 bg-canvas py-12 sm:py-16">
            <div className="mx-auto max-w-6xl px-4">
                <div data-tour="landing-care-helper" className="rounded-[1.5rem] border border-line bg-white p-5 sm:p-7">
                    <Kicker>{L('শীঘ্রই আসছে', 'Coming soon')}</Kicker>
                    <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
                        <div className="max-w-xl">
                            <h2 id="care-helper-h" className="font-display flex items-center gap-2 text-[1.7rem] leading-tight sm:text-[2.2rem]">
                                <HeartHandshake className="h-7 w-7 shrink-0 text-brand-700" /> {L('কেয়ার হেল্পার — শীঘ্রই', 'Care helper — coming soon')}
                            </h2>
                            <p className="mt-2 text-[15px] text-muted">
                                {L('আপনি অফিসে, বাবা-মা বাসায় অসুস্থ? যাচাই করা মানুষ সাথে হাসপাতালে যাবে, বাসায় নার্স বা নমুনা নিতে আসবে — দালাল ছাড়া, ঠিক দামে।', 'At work while parents are unwell at home? A verified helper takes them to hospital, or a nurse / sample collector comes home — no touts, fair price.')}
                            </p>
                        </div>
                        <FormPopover
                            title={L('আগ্রহী হলে নম্বর দিন', 'Leave your number')}
                            placement="bottom-end"
                            width={320}
                            onOpenChange={(o) => o && setF(blank)}
                            saveText={L('জানাতে বলুন', 'Notify me')}
                            saveDisabled={f.phone.replace(/\D/g, '').length !== 11 || !f.services.length}
                            onSave={() => gr_addInterest(f)}
                            footerNote={<p className="text-[11px] text-muted">{L('শুধু সেবা চালু হলে জানাতে — বিজ্ঞাপন নয়।', 'Only to tell you when it launches — no ads.')}</p>}
                            trigger={({ ref, props }) => (
                                <button ref={ref} {...props} type="button" className="inline-flex h-12 items-center gap-2 rounded-2xl bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800">
                                    {L('আগ্রহী হলে নম্বর দিন', 'Leave your number')}
                                </button>
                            )}
                        >
                            <div className="space-y-3">
                                <div>
                                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কোন সেবা দরকার?', 'Which service?')}</div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {HELPER_SERVICES.map((s) => (
                                            <button
                                                key={s.key}
                                                type="button"
                                                aria-pressed={f.services.includes(s.key)}
                                                onClick={() => toggle(s.key)}
                                                className={cx('min-h-10 rounded-full px-3 text-sm ring-1', f.services.includes(s.key) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}
                                            >
                                                {L(s.bn, s.en)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <Field label={L('মোবাইল', 'Mobile')}>
                                    <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                                </Field>
                                <div className="grid grid-cols-2 gap-2">
                                    <Field label={L('নাম (ঐচ্ছিক)', 'Name (optional)')}>
                                        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                                    </Field>
                                    <Field label={L('এলাকা', 'Area')}>
                                        <Input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="Mirpur" />
                                    </Field>
                                </div>
                            </div>
                        </FormPopover>
                    </div>
                    <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {HELPER_SERVICES.map((s) => {
                            const I = ICON[s.key];
                            return (
                                <li key={s.key} className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm font-medium">
                                    <I className="h-5 w-5 shrink-0 text-brand-700" /> {L(s.bn, s.en)}
                                </li>
                            );
                        })}
                    </ul>
                    <p className="mt-3 text-xs text-muted">{L('হেল্পার যাচাই হবে (NID, প্রশিক্ষণ; নার্স হলে রেজিস্ট্রেশন)। ঘুষ বা লাইন ভাঙা নয় — শুধু সাথে থাকা ও পথ দেখানো।', 'Helpers are verified (NID, training; nurses registered). No bribes or queue jumping — just company and guidance.')}</p>
                </div>
            </div>
        </section>
    );
}
