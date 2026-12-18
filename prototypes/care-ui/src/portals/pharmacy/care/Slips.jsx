// Printable Care Desk slips (Bangla): advice slip for OTC cases, referral slip for urgent cases.
// Same print approach as the POS receipt (PrintStyle hides everything except the slip). Paper stays white in dark mode.

import { useStore } from '../../../mock/store';
import { shopOf } from '../../../lib/shop';
import { PrintStyle } from '../pos/Receipt';
import { shortDate, timeOf } from '../../../lib/format';
import { LEVEL, adviceFor, dangerSigns, complaintLabel } from './rules';

const paper = { background: '#fff', color: '#000' };
const Rule = () => <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />;

function Head({ title, c, p }) {
    const shop = shopOf(useStore());
    return (
        <>
            <div className="text-center">
                <div className="text-sm font-bold">{shop.name}</div>
                <div>{[shop.outlet, shop.license && `DGDA Lic: ${shop.license}`].filter(Boolean).join(' · ')}</div>
                <div className="mt-1 font-bold">{title}</div>
            </div>
            <Rule />
            <div className="flex justify-between gap-2">
                <span>
                    {p?.name || 'রোগী'} · {p?.age} বছর · {p?.sex === 'F' ? 'মহিলা' : 'পুরুষ'}
                </span>
                <span>{c.id}</span>
            </div>
            <div>
                তারিখ: {shortDate(new Date().toISOString())} {timeOf(new Date().toISOString())}
            </div>
            <div>সমস্যা: {c.complaint || complaintLabel(c.complaints || [])}</div>
        </>
    );
}

/** OTC advice slip. lines: [{ name, qty, unit, counsel }] */
export function AdviceSlip({ c, p, lines, followHours, pharmacist }) {
    const keys = c.complaints || [];
    return (
        <div>
            <PrintStyle target="care-slip" />
            <div id="care-slip" style={paper} className="mx-auto w-full max-w-[320px] rounded-md px-3 py-4 font-mono text-[11px] leading-snug shadow-md">
                <Head title="পরামর্শপত্র (প্রেসক্রিপশন নয়)" c={c} p={p} />
                <div>
                    মাত্রা: {LEVEL[c.urgency]?.emoji} {LEVEL[c.urgency]?.bn}
                </div>
                <Rule />
                <div className="font-bold">ওষুধ (ফার্মাসিস্টের সিদ্ধান্ত)</div>
                {lines.length ? (
                    lines.map((l) => (
                        <div key={l.name} className="mt-1">
                            <div>
                                • {l.name} — {l.qty} {l.unit}
                            </div>
                            {l.counsel && <div className="pl-3">{l.counsel}</div>}
                        </div>
                    ))
                ) : (
                    <div>—</div>
                )}
                <Rule />
                <div className="font-bold">যা করবেন</div>
                {adviceFor(keys).map((x) => (
                    <div key={x}>• {x}</div>
                ))}
                <Rule />
                <div className="font-bold">এগুলো হলে সাথে সাথে ডাক্তার/হাসপাতালে যান</div>
                {dangerSigns(keys, p).map((x) => (
                    <div key={x}>⚠ {x}</div>
                ))}
                <div className="mt-1">জরুরি: 999 · স্বাস্থ্য বাতায়ন 16263</div>
                {followHours ? (
                    <>
                        <Rule />
                        <div>{followHours} ঘণ্টা পর আমরা SMS-এ খোঁজ নেব: “ভালো / একই / খারাপ”।</div>
                    </>
                ) : null}
                <Rule />
                <div className="text-[10px]">দিয়েছেন: {pharmacist || 'ফার্মাসিস্ট'} · AI সহায়তা ব্যবহার হয়েছে, সিদ্ধান্ত ফার্মাসিস্টের। এটি রোগ নির্ণয় নয়।</div>
            </div>
        </div>
    );
}

/** Referral slip for urgent cases (no medicine given). */
export function ReferralSlip({ c, p, hospital }) {
    const shop = shopOf(useStore());
    return (
        <div>
            <PrintStyle target="care-slip" />
            <div id="care-slip" style={paper} className="mx-auto w-full max-w-[320px] rounded-md px-3 py-4 font-mono text-[11px] leading-snug shadow-md">
                <Head title="রেফারেল স্লিপ — জরুরি" c={c} p={p} />
                <Rule />
                <div className="font-bold">বিপদচিহ্ন (নিয়মে পাওয়া)</div>
                {(c.reasons || []).map((r) => (
                    <div key={r}>🔴 {r}</div>
                ))}
                {c.vitals && Object.values(c.vitals).some(Boolean) && (
                    <div className="mt-1">
                        Vitals:{' '}
                        {Object.entries(c.vitals)
                            .filter(([, v]) => v && v !== '—')
                            .map(([k, v]) => `${k} ${v}`)
                            .join(', ') || '—'}
                    </div>
                )}
                {c.answers?.meds && <div>চলমান ওষুধ: {c.answers.meds}</div>}
                {(p?.allergies || []).length > 0 && <div>অ্যালার্জি: {p.allergies.join(', ')}</div>}
                <div className="mt-1 font-bold">কাউন্টারে কোনো ওষুধ দেওয়া হয়নি।</div>
                <Rule />
                <div className="font-bold">পাঠানো হলো</div>
                <div>{hospital?.name || 'নিকটস্থ জরুরি বিভাগ'}</div>
                {hospital && (
                    <div>
                        {hospital.area} · {hospital.km} km · {hospital.phone}
                    </div>
                )}
                <div className="mt-1">অ্যাম্বুলেন্স / জরুরি: 999 · স্বাস্থ্য বাতায়ন 16263</div>
                <Rule />
                <div className="text-[10px]">{shop.name} · এটি রোগ নির্ণয় নয় — জরুরি মূল্যায়নের জন্য রেফার।</div>
            </div>
        </div>
    );
}
