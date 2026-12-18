// Slice: consultation messages — ONE thread per booking (appointment), shared by doctor, patient, rural provider and pharmacy.
// Video runs on a third-party service (only the call); every message, photo, report and "তথ্য চাই" answer stays here,
// in our database, as part of the medical record.
// Keys (prefix cs_):
//   cs_threads  { [apptId]: [Msg] }
//     Msg = { id, at, from: 'doctor'|'patient'|'provider'|'pharmacy'|'system', text?, img?,
//             kind: 'text'|'photo'|'info_request'|'info_reply'|'system',
//             fields?: ['temp','bp','sugar','spo2','pulse','weight','photo','question'], note?,   (info_request)
//             replyTo?, values?: { temp:{v}, bp:{sys,dia}, … }, by? }                               (info_reply)
//   A request is "open" until an info_reply points at it. Answers are merged into the Care Case vitals (doctor sees them in the case too).

import { vitalsForCase, rateReading, VLEVEL } from '../../lib/vitals';
import { appHolderOf } from '../../lib/contact';

export const INFO_FIELDS = [
    { key: 'temp', label: 'জ্বর (তাপমাত্রা)', short: 'জ্বর কত?' },
    { key: 'bp', label: 'প্রেশার (BP)', short: 'প্রেশার মাপুন' },
    { key: 'sugar', label: 'সুগার', short: 'সুগার কত?' },
    { key: 'spo2', label: 'অক্সিজেন (SpO2)', short: 'অক্সিজেন কত?' },
    { key: 'pulse', label: 'নাড়ি', short: 'নাড়ি কত?' },
    { key: 'weight', label: 'ওজন', short: 'ওজন কত?' },
    { key: 'photo', label: 'ছবি', short: 'ছবি পাঠান' },
];
export const infoLabel = (k) => INFO_FIELDS.find((f) => f.key === k)?.label || k;

const now = () => new Date().toISOString();

/** Who sits with the patient for this booking: a rural provider, a pharmacy counter, or the patient alone. */
export function sideOf(s, apptId) {
    const a = (s.appointments || []).find((x) => x.id === apptId);
    if (!a) return 'patient';
    const opener = (s.careCases || []).find((c) => c.id === a.caseId)?.openedBy || '';
    if (/^p\d/.test(opener)) return 'provider';
    if (a.join === 'sms') return 'patient';
    if ((s.networkPharmacies || []).some((p) => p.id === (a.bookedBy || opener))) return 'pharmacy';
    return 'patient';
}

export default {
    seed: () => ({ cs_threads: {} }),

    actions: ({ setState, getState, notify, nextId }) => {
        const push = (apptId, msg) =>
            setState((s) => ({ ...s, cs_threads: { ...(s.cs_threads || {}), [apptId]: [...(s.cs_threads?.[apptId] || []), { id: nextId('MSG'), at: now(), kind: 'text', ...msg }] } }));

        return {
            /** Text or photo message. */
            cs_send: (apptId, { from, text, img, by }) => {
                if (!text?.trim() && !img) return;
                push(apptId, { from, text: text?.trim(), img, kind: img ? 'photo' : 'text', ...(by ? { by } : {}) });
                // চলমান চিকিৎসা: the team's reply reaches the patient (free app notice; off the app → SMS only if the doctor allows)
                const s1 = getState();
                const j = (s1.cj_journeys || []).find((x) => x.id === apptId);
                if (j && ['doctor', 'nurse'].includes(from)) {
                    const d = (s1.doctors || []).find((x) => x.id === j.doctorId);
                    const who = from === 'nurse' ? `${by || 'নার্স'} (${d?.name || 'ডাক্তার'}-এর দল)` : d?.name || 'ডাক্তার';
                    const line = `${who} উত্তর দিয়েছেন: ${(text || '📷 ছবি').trim().slice(0, 60)}`;
                    const acc = appHolderOf(s1, j.patientId);
                    const pt = (s1.patients || []).find((p) => p.id === j.patientId);
                    setState((x) => ({
                        ...x,
                        ...(from === 'doctor' && j.ask ? { cj_journeys: x.cj_journeys.map((y) => (y.id === j.id ? { ...y, ask: undefined } : y)) } : {}),
                        ...(acc
                            ? { ch_pushes: [{ id: nextId('PU'), at: now(), patientId: acc.id, forPatientId: j.patientId, ref: j.id, kind: 'journey_reply', text: line }, ...(x.ch_pushes || [])] }
                            : j.ai?.sms && pt?.phone
                              ? { sales_smsLog: [{ id: nextId('SMS'), at: now(), to: pt.name, phone: pt.phone, kind: 'journey_reply', ref: j.id, text: `${line} — nkpharmix.app/c/${j.id}` }, ...(x.sales_smsLog || [])] }
                              : {}),
                    }));
                }
                // Demo: the other side answers a doctor's plain message after a moment (real app: the real person).
                if (from === 'doctor' && !img && !j) { // a চলমান চিকিৎসা has a real patient — no demo auto-answer
                    const other = sideOf(getState(), apptId);
                    setTimeout(() => push(apptId, { from: other, text: ['জি, বুঝেছি।', 'ঠিক আছে।', 'ধন্যবাদ, তাই করব।'][Math.floor(Math.random() * 3)] }), 1200);
                }
            },

            /** Doctor asks for readings / a photo — one tap per field (several fields allowed). */
            cs_requestInfo: (apptId, fields, note = '') => {
                push(apptId, { from: 'doctor', kind: 'info_request', fields, note, text: `তথ্য চাই: ${fields.map(infoLabel).join(', ')}` });
                notify('অনুরোধ গেছে — যিনি রোগীর পাশে আছেন তিনি মেপে জানাবেন');
            },

            /** Answer a request: readings (vitals shape) and/or a photo. Readings join the Care Case. */
            cs_answerInfo: (apptId, requestId, by, values = {}, img = null) => {
                const lvl = rateReading(values).level;
                push(apptId, { from: by, kind: 'info_reply', replyTo: requestId, values, img, level: lvl, text: '' });
                const a = getState().appointments.find((x) => x.id === apptId);
                const jr = !a && (getState().cj_journeys || []).find((j) => j.id === apptId); // চলমান চিকিৎসা thread
                if (jr && (values.bp?.sys || values.sugar?.v)) {
                    const at = now();
                    setState((s) => ({ ...s, pat_vitals: [...(s.pat_vitals || []), ...(values.bp?.sys ? [{ id: nextId('V'), at, patientId: jr.patientId, type: 'bp', sys: Number(values.bp.sys), dia: Number(values.bp.dia) }] : []), ...(values.sugar?.v ? [{ id: nextId('V'), at, patientId: jr.patientId, type: 'sugar', value: Number(values.sugar.v), fasting: values.sugar.when === 'fasting' }] : [])] }));
                }
                if (a?.caseId) {
                    const add = vitalsForCase(values);
                    setState((s) => ({
                        ...s,
                        careCases: s.careCases.map((c) =>
                            c.id === a.caseId
                                ? {
                                      ...c, vitals: { ...(c.vitals || {}), ...add },
                                      photos: img ? [...(c.photos || []), { name: `তথ্য-${Date.now()}.jpg`, src: img, kind: 'requested' }] : c.photos,
                                      timeline: [...(c.timeline || []), { at: now(), text: `ডাক্তারের চাওয়া তথ্য পাঠানো হলো${Object.keys(add).length ? ` — ${Object.entries(add).map(([k, v]) => `${k} ${v}`).join(', ')}` : ''}${img ? ' + ছবি' : ''}` }],
                                  }
                                : c,
                        ),
                    }));
                }
                notify(lvl >= 2 ? `পাঠানো হলো — মাপটা ${VLEVEL[lvl].label} সীমায়, ডাক্তার দেখছেন` : 'পাঠানো হলো — ডাক্তার দেখতে পাবেন');
            },
        };
    },
};
