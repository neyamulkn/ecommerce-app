// Shared cross-portal slice (owned by the foundation, not by a portal).
// Holds healthcare + trade entities and the actions that move data BETWEEN portals.
//
// Slice contract (all slices):
//   export default { seed: () => ({ ...stateKeys }), actions: (api) => ({ ...fns }) }
//   api = { setState, getState, notify, nextId, deductFefo }

import { distanceKm } from '../../lib/geo';
import * as care from '../care';
import { rxLeftItems } from '../../lib/rxDispense';
import * as trade from '../trade';
import { unitBase } from '../../lib/format';
import { applyWac } from '../../lib/stock';
import { serialFor } from '../../lib/booking';
import { contactFor } from '../../lib/contact';
import { chargeQuota } from './fees';
import { supBill } from '../supplierSync';
import { takeStock, restOf, waitPo, restText } from './supplierTrade';
import { serveRequests, stillShort, arrivedPatch, arrivedText } from '../../lib/requestArrive';

const now = () => new Date().toISOString();
/**
 * The private link in the patient's SMS (care.app/r/<token>): 10 random letters/digits, never the 6-letter counter code —
 * a guessed code must not open someone's name and medicines (a pharmacy still needs the patient's OK for the code).
 * Real build: random 128-bit token, stored hashed; revocable.
 */
export const newLinkToken = () => Array.from({ length: 10 }, () => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 56)]).join('');

/** New order status + its time in the order's log (the timeline / tracking page show when each step happened). */
export const withStatus = (o, status) => (o.status === status ? o : { ...o, status, log: [...(o.log || [{ s: o.status, at: o.at }]), { s: status, at: now() }] });

/** The patient's open Care Case from the last 24 h (e.g. the AI check done minutes ago) — a booking carries it to the doctor. */
export const recentOpenCase = (s, patientId) => {
    const recent = Date.now() - 24 * 3600e3;
    return (s.careCases || []).find((c) => c.patientId === patientId && !['closed', 'referred'].includes(c.status) && new Date(c.openedAt).getTime() > recent)?.id;
};

export default {
    seed: () => ({
        doctors: care.doctors,
        patients: care.patients,
        appointments: care.appointments,
        careCases: care.careCases,
        specialistRequests: care.specialistRequests,
        prescriptions: care.prescriptions.map((r) => (['issued', 'dispensed'].includes(r.status) && !r.linkToken ? { ...r, linkToken: newLinkToken() } : r)),
        followups: care.followups,
        orders: care.orders,
        networkPharmacies: care.networkPharmacies,
        p2p: care.p2p,
        supplierRequests: trade.supplierRequests,
        purchaseOrders: trade.purchaseOrders,
        statements: trade.statements,
        supplierOutletBook: trade.supplierOutletBook,
        supplierTeam: trade.supplierTeam,
        supplierZones: trade.supplierZones,
        my_place: null, // "আমার এলাকা" { locationId, lat, lng, pinFrom } — null = demo point (lib/geo PATIENT_LOC)
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /**
         * The visitor's / patient's own place (ui/MyPlaceChip: GPS or area). Every pharmacy's distance is worked out
         * again from here once, so lists, maps and medicine search follow without each page changing.
         * Real build: sent as ?lat&lng (or location_id) on every "near me" request; saved on the patient's account.
         */
        me_setPlace: (place) =>
            setState((s) => ({
                ...s,
                my_place: place,
                networkPharmacies: (s.networkPharmacies || []).map((p) => (p.lat != null && place?.lat != null ? { ...p, distanceKm: distanceKm(place, p) } : p)),
            })),

        /* ---------- prescriptions ---------- */

        /** Insert or update a prescription (doctor portal). */
        saveRx: (rx) => {
            // the last 6 = the Rx code people read out at the counter → no 0/O or 1/I look-alikes (field test 2026-11-23)
            const id = rx.id || `RX-26-${Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')}`;
            setState((s) => {
                const exists = s.prescriptions.some((r) => r.id === id);
                const row = { access: [], status: 'draft', ...rx, id, code: rx.code || id.slice(-6) };
                return { ...s, prescriptions: exists ? s.prescriptions.map((r) => (r.id === id ? { ...r, ...row } : r)) : [row, ...s.prescriptions] };
            });
            return id;
        },

        /**
         * Stop one medicine of an earlier Rx ("বন্ধ") — the doctor changed it (new Rx with another medicine) or told the
         * patient in the chamber. The line stays on the Rx for history; reminders, refill and "বাসায় কেমন চলছে" end.
         * by = 'doctor' (from the pad) | 'patient' (the doctor said so, off the app). PATCH /prescriptions/{id}/items/{idx}/stop
         */
        rx_stopLine: (rxId, idx, by = 'doctor', byName = '') => {
            setState((s) => ({
                ...s,
                prescriptions: s.prescriptions.map((r) => (r.id === rxId ? { ...r, items: r.items.map((it, i) => (i === idx ? { ...it, stoppedAt: now(), stoppedBy: by, stoppedByName: byName } : it)) } : r)),
            }));
        },
        /** Undo a stop (pressed by mistake). */
        rx_resumeLine: (rxId, idx) => {
            setState((s) => ({
                ...s,
                prescriptions: s.prescriptions.map((r) => (r.id === rxId ? { ...r, items: r.items.map((it, i) => (i === idx ? { ...it, stoppedAt: null, stoppedBy: null, stoppedByName: null } : it)) } : r)),
            }));
        },

        /**
         * Finalize: draft → issued (only physician/specialist UI should call this).
         * Care Case Rx: the case moves to `rx_ready` and, when a pharmacy booked the consult (appointment.bookedBy) and the
         * patient agreed at booking (case.consent.rxShare), that pharmacy gets access automatically → "Rx এসেছে" at its counter.
         */
        issueRx: (rxId) => {
            // Computed inside the updater: saveRx() is usually called just before in the same tick.
            setState((s) => {
                const rx = s.prescriptions.find((r) => r.id === rxId);
                const cc = rx?.caseId ? s.careCases.find((c) => c.id === rx.caseId) : null;
                const appt = cc ? s.appointments.find((a) => a.caseId === cc.id && a.bookedBy && (!rx.apptId || a.id === rx.apptId)) : null;
                const pharmacyId = appt?.bookedBy || cc?.bookedBy || null;
                const pharmacy = pharmacyId && s.networkPharmacies.find((p) => p.id === pharmacyId);
                const share = !!(pharmacy && cc?.consent?.rxShare);
                const doc = s.doctors.find((d) => d.id === rx?.doctorId);
                // Written in a pharmacy chamber → that shop gets it in "Rx এসেছে" (the patient is standing there). Any other
                // shop still needs the Rx code / patient's OK.
                const shopId = (doc?.chambers || []).find((c) => c.id === rx?.chamberId)?.pharmacyId;
                let access = share && !(rx.access || []).some((a) => a.grantee === pharmacyId) ? [...(rx.access || []), { grantee: pharmacyId, at: now(), via: 'case', ref: cc.id }] : rx?.access;
                if (shopId && !(access || []).some((a) => a.grantee === shopId)) access = [...(access || []), { grantee: shopId, at: now(), via: 'chamber', ref: rx.chamberId }];
                return {
                ...s,
                prescriptions: s.prescriptions.map((r) => (r.id === rxId ? { ...r, status: 'issued', issuedAt: now(), access, linkToken: r.linkToken || newLinkToken() } : r)),
                careCases: cc
                    ? s.careCases.map((c) =>
                          c.id === cc.id
                              ? {
                                    ...c,
                                    rxId,
                                    status: share ? 'rx_ready' : c.status,
                                    timeline: [
                                        ...(c.timeline || []),
                                        { at: now(), text: `Rx ইস্যু — ${doc?.name || ''} · Rx ${rx.code || rxId.slice(-6)}${share ? ` · রোগীর সম্মতিতে ${pharmacy.name}-এ পাঠানো হয়েছে` : ''}` },
                                    ],
                                }
                              : c,
                      )
                    : s.careCases,
                };
            });
            notify('প্রেসক্রিপশন ইস্যু হয়েছে — রোগীর অ্যাপ ও SMS-এ Rx Code গেছে');
            setTimeout(() => {
                const s = getState();
                const cc = s.careCases.find((c) => c.rxId === rxId && c.status === 'rx_ready');
                const ph = cc && s.networkPharmacies.find((p) => p.id === cc.bookedBy);
                if (ph) notify(`প্রেসক্রিপশন ইস্যু — রোগীর সম্মতিতে ${ph.name}-এ “Rx এসেছে”`);
            }, 60);
        },

        /** Patient allows a pharmacy to open a prescription once (time-limited in real app). */
        // via: 'otp' | 'app' (the patient allowed) | 'code' | 'qr' (the patient handed over the code / QR = allowed,
        // owner 2026-11-23 — same rule at the POS and on the প্রেসক্রিপশন page). Every opening stays on the patient's
        // "কে দেখেছে" list. A phone-number search still needs the patient's OK.
        grantRxAccess: (rxId, grantee = 'shifa', via = 'otp') => {
            setState((s) => ({
                ...s,
                prescriptions: s.prescriptions.map((r) => (r.id === rxId ? { ...r, access: [...(r.access || []), { grantee, at: now(), once: true, via }] } : r)),
            }));
            if (via === 'otp' || via === 'app') notify('রোগী অনুমতি দিয়েছেন — প্রেসক্রিপশন খোলা হলো');
        },

        /** Pharmacy: push a prescription's items into the POS cart (keeps the Care Case link so the sale closes the case). */
        rxToPos: (rxId) => {
            const s = getState();
            const rx = s.prescriptions.find((r) => r.id === rxId);
            if (!rx) return;
            // Only what is still left on the prescription (another pharmacy may have given part of it).
            // Rx items carry master ids (or a doctor's own medicine) → this shop's own row when it keeps it; otherwise the
            // line stays as written and the POS shows it as "not in your list" so the pharmacist finds an equivalent.
            const known = [...s.medicines, ...(s.adm_globalMedicines || []), ...(s.adm_customMeds || [])];
            const masterIdOf = (id) => (s.adm_customMeds || []).find((c) => c.id === id)?.globalId ?? id;
            const shopIdOf = (id) => (s.medicines.some((m) => m.id === id) ? id : s.medicines.find((m) => m.globalId != null && String(m.globalId) === String(masterIdOf(id)))?.id ?? id);
            const lines = rxLeftItems(rx, known).filter((i) => !i.stoppedAt).map((i) => ({ medicineId: shopIdOf(i.medicineId), unit: i.leftUnit, qty: i.leftQty }));
            setState((st) => ({ ...st, posDraft: { lines, rxId, caseId: rx.caseId || undefined, customerName: s.patients.find((p) => p.id === rx.patientId)?.name } }));
        },

        /* ---------- appointments / cases ---------- */

        bookAppointment: (appt) => {
            const id = nextId('AP');
            // Clinical handoff: link the patient's open Care Case (e.g. the AI check done minutes ago) so the
            // doctor opens one case with the summary instead of asking everything again.
            const s0 = getState();
            const openCase = appt.caseId || recentOpenCase(s0, appt.patientId);
            const doc = s0.doctors.find((d) => d.id === appt.doctorId);
            // who hears the news (the booker's app account, or the patient's family account / phone) — lib/contact.js
            const contact = appt.contactId || appt.contactPhone ? {} : contactFor(s0, { patientId: appt.patientId, bookerId: appt.bookerId, bookerType: appt.bookerType });
            setState((s) => {
                // Serial = this chamber's bookings that day + 1 (same count the booking screen shows).
                const serial = serialFor(s.appointments, appt);
                return {
                    ...s,
                    fee_usage: chargeQuota(s, appt.bookingFee),
                    appointments: [...s.appointments, { id, status: 'confirmed', serial, bookedAt: now(), ...contact, ...appt, caseId: openCase || undefined }],
                    careCases: openCase
                        ? s.careCases.map((c) =>
                              c.id === openCase ? { ...c, status: 'doctor', doctorId: appt.doctorId, timeline: [...(c.timeline || []), { at: now(), text: `ডাক্তার বুক — ${doc?.name ?? ''} (${id})` }] } : c,
                          )
                        : s.careCases,
                };
            });
            notify('Appointment কনফার্ম হয়েছে');
            return id;
        },

        setAppointmentStatus: (id, status) => setState((s) => ({ ...s, appointments: s.appointments.map((a) => (a.id === id ? { ...a, status } : a)) })),

        /** Create or update a care case; `log` appends a timeline row. */
        upsertCase: (cc, log) => {
            const id = cc.id || nextId('CC');
            setState((s) => {
                const exists = s.careCases.some((c) => c.id === id);
                const entry = log ? [{ at: now(), text: log }] : [];
                const careCases = exists
                    ? s.careCases.map((c) => (c.id === id ? { ...c, ...cc, timeline: [...(c.timeline || []), ...entry] } : c))
                    : [{ openedAt: now(), timeline: entry, attachments: [], ...cc, id }, ...s.careCases];
                return { ...s, careCases };
            });
            return id;
        },

        /* ---------- online orders ---------- */

        /**
         * One order from any door (patient app, public medicine page, doctor, refill). Every order gets:
         *  - `log` [{ s, at }] — when each step happened (the timeline and the tracking page read it);
         *  - `track` — a random code for the no-login tracking link /o/{id}?t= (family can follow it; no SMS needed);
         *  - `offApp` when the shop does not use the app — nobody would answer in-app, so it is confirmed by phone
         *    (support calls the shop; the patient also sees the shop's number) — `ord_phoneConfirm`.
         */
        placeOrder: (order) => {
            const id = nextId('ORD');
            const at = now();
            const ph = (getState().networkPharmacies || []).find((p) => p.id === order.pharmacyId);
            const offApp = !!ph && !ph.live && ph.connected === false;
            const track = Math.random().toString(36).slice(2, 10);
            setState((s) => ({
                ...s,
                orders: [{ id, at, status: 'new', log: [{ s: 'new', at }], track, ...(offApp ? { offApp: true } : {}), ...order }, ...s.orders],
                // Sending a prescription with an order IS the patient's consent for that pharmacy — no second OTP.
                prescriptions: order.rxId
                    ? s.prescriptions.map((r) =>
                          r.id === order.rxId && !(r.access || []).some((a) => a.grantee === order.pharmacyId)
                              ? { ...r, access: [...(r.access || []), { grantee: order.pharmacyId, at: now(), via: 'order', ref: id }] }
                              : r,
                      )
                    : s.prescriptions,
            }));
            notify(offApp ? 'অর্ডার পাঠানো হয়েছে — দোকানটা অ্যাপে নেই, ফোন করে নিশ্চিত করা হচ্ছে' : 'অর্ডার পাঠানো হয়েছে — ফার্মেসি কনফার্ম করবে');
            return id;
        },

        setOrderStatus: (id, status) => setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? withStatus(o, status) : o)) })),

        /**
         * Off-app shop: the medicine reached home — told by the guardian ("হ্যাঁ, পেয়েছে", after calling home) or taken as
         * received 3 days after the shop agreed with no answer (by: 'assumed' — shown, can be undone with "এখনো না").
         */
        ord_markReceived: (id, by = 'guardian') => {
            setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...withStatus(o, 'delivered'), receivedBy: by } : o)) }));
            if (by !== 'assumed') notify('ঠিক আছে — ওষুধ পৌঁছেছে লেখা হলো');
        },
        /** "এখনো না" — ask again tomorrow (and undo an assumed receipt). */
        ord_notYet: (id) => {
            const until = new Date(Date.now() + 864e5).toISOString();
            setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...(o.status === 'delivered' && o.receivedBy === 'assumed' ? withStatus(o, 'accepted') : o), askAfter: until, receivedBy: undefined } : o)) }));
            notify('কাল আবার জিজ্ঞেস করবো — দরকার হলে ফার্মেসিতে ফোন করুন', 'info');
        },

        /** Off-app shop: support (or the patient) called the shop — yes → accepted, no → rejected with the reason. */
        ord_phoneConfirm: (id, ok, reason = '') => {
            setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...withStatus(o, ok ? 'accepted' : 'rejected'), confirmedBy: 'phone', ...(ok ? {} : { rejectReason: reason || 'দোকানে ওষুধ নেই' }) } : o)) }));
            notify(ok ? 'দোকান ফোনে রাজি হয়েছে — অর্ডার নেওয়া হলো' : 'দোকান রাজি হয়নি — অন্য দোকান বেছে নিন', ok ? 'success' : 'error');
        },

        /* ---------- pharmacy ↔ supplier ---------- */

        sendSupplierRequest: (req) => {
            const id = nextId('SRQ');
            setState((s) => ({ ...s, supplierRequests: [{ id, pharmacyId: 'shifa', at: now(), status: 'open', offers: [], supplierIds: [], ...req }, ...s.supplierRequests] }));
            notify(req.urgent ? 'জরুরি রিকোয়েস্ট — সাপ্লায়াররা সাথে সাথে পেয়েছে' : 'রিকোয়েস্ট পাঠানো হয়েছে');
            return id;
        },

        /** Supplier portal: respond with an offer. */
        submitOffer: (requestId, offer) => {
            setState((s) => ({
                ...s,
                supplierRequests: s.supplierRequests.map((r) =>
                    r.id === requestId ? { ...r, status: 'offered', offers: [...r.offers, { id: nextId('OF'), at: now(), status: 'open', ...offer }] } : r,
                ),
            }));
            notify('অফার পাঠানো হয়েছে');
        },

        /** Pharmacy accepts one offer → a PO is created for that supplier. */
        acceptOffer: (requestId, offerId) => {
            const poId = nextId('PO');
            setState((s) => {
                const req = s.supplierRequests.find((r) => r.id === requestId);
                const offer = req.offers.find((o) => o.id === offerId);
                const po = {
                    id: poId, pharmacyId: req.pharmacyId, supplierId: offer.supplierId, at: now(), status: 'ordered', fromRequest: requestId,
                    lines: req.lines.map((l) => ({ ...l, rate: offer.rate })),
                };
                return {
                    ...s,
                    purchaseOrders: [po, ...s.purchaseOrders],
                    supplierRequests: s.supplierRequests.map((r) =>
                        r.id === requestId ? { ...r, status: 'ordered', offers: r.offers.map((o) => ({ ...o, status: o.id === offerId ? 'accepted' : 'closed' })) } : r,
                    ),
                    requests: s.requests.map((q) => (req.lines.some((l) => l.medicineId === q.medicineId) && ['requested', 'planned'].includes(q.status) ? { ...q, status: 'ordered' } : q)),
                };
            });
            notify(`অফার নেওয়া হলো — ${poId} তৈরি হয়েছে`);
            return poId;
        },

        createPO: (po) => {
            const id = nextId('PO');
            setState((s) => ({ ...s, purchaseOrders: [{ id, pharmacyId: 'shifa', at: now(), status: 'ordered', ...po }, ...s.purchaseOrders] }));
            notify(`${id} তৈরি হয়েছে`);
            return id;
        },

        /** Supplier portal: dispatch with batch/expiry per line. */
        /** meta: { deliveryBy } — who carries it (route sheet). */
        dispatchPO: (poId, lines, meta = {}) => {
            // Our demo supplier keeps a warehouse: what the godown cannot give now stays open as a "পরে দেব" order
            // for the same shop (it used to vanish from the order). Worked out once from the stock as it is.
            const s0 = getState();
            const po0 = s0.purchaseOrders.find((p) => p.id === poId);
            const ours = po0?.supplierId === trade.supplierUser && s0.sup_stock;
            const sent0 = ours ? takeStock(s0.sup_stock, lines || po0.lines, poId).lines : null;
            if (ours && !sent0.length) return notify(`${poId}: গুদামে কিছুই নেই — অর্ডার "নতুন"-এ থাকল; কোম্পানি থেকে মাল তুললে পাঠান`, 'error');
            const rest = ours ? restOf(lines || po0.lines, sent0) : [];
            const boId = rest.length ? nextId('PO') : null;
            setState((s) => {
                const po = s.purchaseOrders.find((p) => p.id === poId);
                const taken = ours ? takeStock(s.sup_stock, lines || po.lines, poId) : null;
                return {
                    ...s,
                    ...(taken ? { sup_stock: taken.stock, sup_stockMoves: [...taken.moves, ...(s.sup_stockMoves || [])] } : {}),
                    purchaseOrders: [
                        ...(boId ? [waitPo(po, rest, boId)] : []),
                        ...s.purchaseOrders.map((p) => (p.id === poId ? { ...p, ...meta, status: 'dispatched', dispatchedAt: now(), lines: taken ? taken.lines : lines || p.lines, ...(boId ? { backorderId: boId } : {}) } : p)),
                    ],
                };
            });
            notify(boId ? `মাল পাঠানো হয়েছে · গুদামে ছিল না (${restText(rest)}) — "পরে দেব" ${boId}-এ খোলা, দোকানও দেখবে` : 'মাল পাঠানো হয়েছে — ফার্মেসি নোটিফিকেশন পেয়েছে');
        },

        /**
         * Supplier: "দিতে পারব না" — a new order or a "পরে দেব" rest the supplier will not send (company short, credit
         * stopped …). The shop gets it in its bell with the reason and one tap "অন্য সাপ্লায়ার থেকে আনুন" (po_moveToOther).
         * Owner 2026-11-28 (ChatGPT/Gemini check): before this the screen said "কারণসহ বাতিল করুন" but had no button.
         * Real build: POST /supplier/purchase-orders/{id}/cancel { reason } → PO cancelled_by supplier + shop notification.
         */
        sup_cancelOrder: (poId, reason) => {
            const po = getState().purchaseOrders.find((p) => p.id === poId);
            if (!po || !['ordered', 'proposed'].includes(po.status)) return false;
            setState((s) => ({ ...s, purchaseOrders: s.purchaseOrders.map((p) => (p.id === poId ? { ...p, status: 'cancelled', cancelledBy: 'supplier', cancelledAt: now(), cancelReason: reason || 'মাল দিতে পারব না' } : p)) }));
            notify(`${poId} বাতিল — দোকান খবর পেয়েছে, অন্য সাপ্লায়ার থেকে আনতে পারবে`);
            return true;
        },

        /**
         * Pharmacy confirms goods: accepted[i] = boxes/units accepted for line i.
         * Stock rises ONLY here (chat rule), batches + movements + supplier due + PO status.
         */
        // extra: { checks: [{ received, damaged, wrong }] per line (kept on the PO as the GRN discrepancy record),
        //          expiries: ['YYYY-MM-DD'] typed at the counter when the supplier's line had none }.
        // Accepted never exceeds what was sent; expired or undated lines never enter stock (no invented +500-day expiry).
        receivePO: (poId, accepted, { checks = [], expiries = [] } = {}) => {
            const s0 = getState();
            const po = s0.purchaseOrders.find((p) => p.id === poId);
            if (!po) return;
            // one delivery is received once (double tap / slow net): stock must never go up twice — real build: idempotent GRN
            if (po.status !== 'dispatched') {
                notify(`${poId} আগেই বুঝে নেওয়া হয়েছে — স্টক আবার বাড়েনি`, 'info');
                return null;
            }
            const expOf = (l, i) => l.expiry || expiries[i] || null;
            const bad = po.lines.filter((l, i) => (accepted?.[i] ?? l.qty) > 0 && (!expOf(l, i) || new Date(expOf(l, i)) < new Date(new Date().toDateString())));
            if (bad.length) {
                notify('মেয়াদ নেই বা শেষ — ওই লাইন নেওয়া যাবে না (০ লিখুন, সাপ্লায়ারকে ফেরত দিন)', 'error');
                return null;
            }
            const purId = nextId('PUR');
            const ids = { inv: nextId('SI'), col: nextId('COL') };
            let backorderId = null;
            let told = null;
            setState((s) => {
                let bid = Math.max(0, ...s.batches.map((b) => b.id)) + 1;
                const lines = po.lines.map((l, i) => {
                    const med = s.medicines.find((m) => m.id === l.medicineId);
                    const base = unitBase(med, l.unit);
                    const acc = Math.min(l.qty, Math.max(0, accepted?.[i] ?? l.qty));
                    return { ...l, accepted: acc, base, med, expiry: expOf(l, i) };
                });
                const newBatches = lines
                    .filter((l) => l.accepted > 0)
                    .map((l) => ({ id: bid++, medicineId: l.medicineId, batch: l.batch || `GRN-${poId}-${bid}`, expiry: l.expiry, qty: l.accepted * l.base, cost: l.rate / l.base, mrp: l.med?.mrp }));
                const total = Math.round(lines.reduce((a, l) => a + l.accepted * l.rate, 0)); // bills in whole taka
                const moves = newBatches.map((b) => ({ id: nextId('MV'), at: now(), medicineId: b.medicineId, batch: b.batch, qty: b.qty, type: 'Goods Receive', ref: poId }));
                // Waiting customers: first come first served while the qty covers them; those covered are told and the
                // medicine is kept for them (lib/requestArrive — the same rule as মাল কেনা and the manual button).
                const got = {};
                newBatches.forEach((b) => (got[b.medicineId] = (got[b.medicineId] || 0) + b.qty));
                // Short delivery ("বাকি মাল পরে দেব"): what did not come in (short + damaged + wrong) stays open as a
                // follow-up order to the same supplier, so nobody has to remember the 8 missing boxes.
                const rest = lines.filter((l) => l.qty - l.accepted > 0).map(({ med, base, accepted, received, damaged, wrong, ...l }) => ({ ...l, qty: l.qty - accepted, batch: undefined, expiry: undefined }));
                if (rest.length) backorderId = nextId('PO');
                // asks this delivery did not cover and nothing else is bringing → back to "কিনতে হবে"
                const served = serveRequests(s, got);
                told = arrivedPatch(s, served, stillShort(s, got, served, { poId, supplierId: po.supplierId, comingMeds: rest.map((l) => l.medicineId) }));
                return {
                    ...s,
                    medicines: applyWac(s.medicines, s.batches, newBatches.map((b) => ({ medicineId: b.medicineId, qty: b.qty, cost: b.cost }))),
                    batches: [...s.batches, ...newBatches],
                    movements: [...moves, ...s.movements],
                    purchases: [{ id: purId, supplierId: po.supplierId, invoice: poId, total, paid: 0, poId, at: now(), lines: lines.map(({ med, ...l }) => l) }, ...s.purchases],
                    purchaseOrders: [
                        ...(rest.length ? [{ id: backorderId, pharmacyId: po.pharmacyId, supplierId: po.supplierId, at: now(), status: 'ordered', lines: rest, backorderOf: poId, note: `বাকি মাল — ${poId}-এর না-আসা অংশ` }] : []),
                        ...s.purchaseOrders.map((p) =>
                            p.id === poId
                                ? { ...p, status: 'received', receivedAt: now(), ...(rest.length ? { backorderId } : {}), lines: p.lines.map((l, i) => ({ ...l, accepted: lines[i].accepted, ...(checks[i] ? { received: checks[i].received, damaged: checks[i].damaged || 0, wrong: checks[i].wrong || 0 } : {}), ...(!l.expiry && lines[i].expiry ? { expiry: lines[i].expiry } : {}) })) }
                                : p,
                        ),
                    ],
                    suppliers: s.suppliers.map((sp) => (sp.id === po.supplierId ? { ...sp, due: sp.due + total, lastPurchase: now().slice(0, 10) } : sp)),
                    ...told.patch(s),
                    supplierRequests: s.supplierRequests.map((r) => (r.id === po.fromRequest ? { ...r, status: 'completed' } : r)),
                    // Supplier invoice for exactly what was accepted (short / damaged lines are not billed).
                    ...supBill(s, { supplierId: po.supplierId, total, paid: 0, ref: poId, poId, ids }),
                };
            });
            notify(backorderId ? `মাল বুঝে নেওয়া হয়েছে (${purId}) — না-আসা অংশ "বাকি মাল" অর্ডার ${backorderId}-এ খোলা থাকল${arrivedText(told || {})}` : `মাল বুঝে নেওয়া হয়েছে — স্টক বেড়েছে (${purId})${arrivedText(told || {})}`);
            return purId;
        },
    }),
};
