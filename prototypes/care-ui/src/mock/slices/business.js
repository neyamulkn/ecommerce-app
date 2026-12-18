import { flatLocations, locationByName } from '../../lib/locations';
// Slice owned by: Agent F — Admin, Supplier and Partner portals.
// Contract: seed() returns NEW state keys (prefix them to avoid clashes);
// actions(api) returns functions. api = { setState, getState, notify, nextId, deductFefo }.
// Actions may update shared keys (e.g. batches, movements, prescriptions) with setState(s => ...).
//
// State keys: adm_* (Platform Admin), sup_* (Supplier portal, demo = supplier 1), ptn_* (Partner portal).
// Generic helpers bizAdd / bizUpdate / bizRemove / bizSet work on any array/object key and
// later map 1:1 to REST calls (POST / PATCH / DELETE / PUT on the matching resource).
//
// Agent O keys: adm_categories, adm_areaSuggestions (new area/market queue), adm_triageProtocols
// (versions Draft → Clinical review → Published), adm_smsUsage (SMS credit + gateway per pharmacy),
// sup_returns + sup_returnDecisions + sup_creditNotes (Returned tab; also reads stk_purchaseReturns / stk_claims),
// sup_demandSplit (exact brand vs equivalent generic, 30 days), sup_deals (hot deals / schemes pushed),
// sup_mrpFeed (supplier MRP change feed → also queued in adm_mrpQueue). Credit limit lives on supplierOutletBook rows.

import { daysFromNow, taka } from '../../lib/format';
import { phoneKey } from '../../lib/contact';
import { packFor } from '../../lib/stockImport';
import { medicines } from '../data';
import { OUR_OUTLET } from '../supplierSync';
import { supplierUser as SUPPLIER_ME } from '../trade';
import { rulesOf, kindOf, firstCommission, monthlyShare, slabBonus } from '../../lib/partnerEarnings';

const now = () => new Date().toISOString();
const at = (dayOffset, h = 10, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};
const d = daysFromNow;

export const ADMIN_ACTOR = 'Nadia Islam (Super Admin)';

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */

const pharmacies = [
    { id: 'ph1', name: 'Shifa Pharmacy', owner: 'Hasan Ali', phone: '01811-000111', division: 'Dhaka', district: 'Dhaka', area: 'Mirpur 10', plan: 'pro', status: 'trial', renewal: d(9), joined: d(-21), outlets: 1, staff: 3, usage: { invoices: 1240, skus: 860, aiScans: 42 }, licence: 'DL-DHK-21987', partner: null },
    { id: 'ph2', name: 'Lakeside Pharma', owner: 'Mahbub Alam', phone: '01833-000333', division: 'Dhaka', district: 'Dhaka', area: 'Mirpur 2', plan: 'enterprise', status: 'active', renewal: d(18), joined: d(-240), outlets: 6, staff: 28, usage: { invoices: 18400, skus: 4100, aiScans: 610 }, licence: 'DL-DHK-08812', partner: null },
    { id: 'ph3', name: 'Popular Medicine Corner', owner: 'Shamim Reza', phone: '01822-000222', division: 'Dhaka', district: 'Dhaka', area: 'Mirpur 11', plan: 'starter', status: 'active', renewal: d(4), joined: d(-130), outlets: 1, staff: 2, usage: { invoices: 2210, skus: 640, aiScans: 0 }, licence: 'DL-DHK-15540', partner: null },
    { id: 'ph4', name: 'Rahman Pharmacy', owner: 'Abdur Rahman', phone: '01712-998877', division: 'Rangpur', district: 'Rangpur', area: 'Station Market, Mithapukur', plan: 'starter', status: 'active', renewal: d(22), joined: d(-75), outlets: 1, staff: 2, usage: { invoices: 980, skus: 410, aiScans: 5 }, licence: 'DL-RNG-03321', partner: 'ptn1' },
    { id: 'ph5', name: 'Tamanna Pharmacy', owner: 'Rafiqul Islam', phone: '01730-112244', division: 'Chattogram', district: 'Chattogram', area: 'Agrabad', plan: 'pro', status: 'active', renewal: d(12), joined: d(-180), outlets: 2, staff: 7, usage: { invoices: 6400, skus: 1900, aiScans: 120 }, licence: 'DL-CTG-11872', partner: null },
    { id: 'ph6', name: 'Sylhet Drug House', owner: 'Jahanara Begum', phone: '01740-556677', division: 'Sylhet', district: 'Sylhet', area: 'Zindabazar', plan: 'pro', status: 'expired', renewal: d(-6), joined: d(-400), outlets: 1, staff: 4, usage: { invoices: 120, skus: 1200, aiScans: 0 }, licence: 'DL-SYL-02210', partner: null },
    { id: 'ph7', name: 'Padma Pharmacy', owner: 'Golam Mostafa', phone: '01750-223311', division: 'Rajshahi', district: 'Rajshahi', area: 'Shaheb Bazar', plan: 'starter', status: 'trial', renewal: d(3), joined: d(-11), outlets: 1, staff: 1, usage: { invoices: 86, skus: 150, aiScans: 0 }, licence: 'DL-RAJ-07765', partner: null },
    { id: 'ph8', name: 'Khulna Medical Store', owner: 'Anwar Hossain', phone: '01760-778899', division: 'Khulna', district: 'Khulna', area: 'Dakbangla', plan: 'pro', status: 'active', renewal: d(27), joined: d(-300), outlets: 3, staff: 9, usage: { invoices: 9100, skus: 2300, aiScans: 205 }, licence: 'DL-KHL-04412', partner: null },
    { id: 'ph9', name: 'Bogura Health Pharmacy', owner: 'Nurul Amin', phone: '01770-445566', division: 'Rajshahi', district: 'Bogura', area: 'Satmatha', plan: 'starter', status: 'active', renewal: d(15), joined: d(-60), outlets: 1, staff: 2, usage: { invoices: 1500, skus: 520, aiScans: 0 }, licence: 'DL-BOG-01290', partner: 'ptn1' },
    { id: 'ph10', name: 'Cumilla Care Pharmacy', owner: 'Sharmin Sultana', phone: '01780-667788', division: 'Chattogram', district: 'Cumilla', area: 'Kandirpar', plan: 'pro', status: 'trial', renewal: d(6), joined: d(-8), outlets: 1, staff: 3, usage: { invoices: 210, skus: 330, aiScans: 12 }, licence: 'DL-CUM-05531', partner: null },
    { id: 'ph11', name: 'Mymensingh Pharma Point', owner: 'Kamal Uddin', phone: '01790-889900', division: 'Mymensingh', district: 'Mymensingh', area: 'Ganginar Par', plan: 'starter', status: 'expired', renewal: d(-14), joined: d(-210), outlets: 1, staff: 2, usage: { invoices: 0, skus: 380, aiScans: 0 }, licence: 'DL-MYM-02281', partner: null },
    { id: 'ph13', name: 'Shapla Pharmacy', owner: 'Mominul Haque', phone: '01724-606060', division: 'Rangpur', district: 'Rangpur', area: 'Jahaj Company Mor', plan: 'starter', status: 'active', renewal: d(25), joined: d(-20), outlets: 1, staff: 2, usage: { invoices: 310, skus: 280, aiScans: 0 }, licence: 'DL-RNG-04410', partner: 'ptn1' },
    { id: 'ph12', name: 'Barishal Medicine Hall', owner: 'Delwar Hossain', phone: '01710-334455', division: 'Barishal', district: 'Barishal', area: 'Sadar Road', plan: 'pro', status: 'active', renewal: d(2), joined: d(-150), outlets: 2, staff: 5, usage: { invoices: 4300, skus: 1500, aiScans: 64 }, licence: 'DL-BAR-03374', partner: null },
];

// Limits + features only — the price lives in adm_fees.prices (slices/fees.js, Admin → "ফি ও প্ল্যান").
const plans = [
    { id: 'starter', name: 'Starter', outlets: 1, staff: 3, skus: 2000, features: 'POS, Catalog, Purchase, Supplier, Inventory, Request, Customer Due, Finance basic, Reports basic' },
    { id: 'pro', name: 'Pro', outlets: 3, staff: 10, skus: 10000, features: '+ Patient/Refill, Rx Inbox, Advanced reports, Supplier Network, Online Orders, Doctor Network' },
    { id: 'enterprise', name: 'Enterprise', outlets: 0, staff: 0, skus: 0, features: '+ Warehouse, Central purchase, Approvals, API (0 = unlimited)' },
];

const addons = [
    { id: 'ai_scan', name: 'AI Scan (OCR)', price: 300, per: 'মাস', active: 24, on: true },
    { id: 'ai_care', name: 'AI Care Assistant', price: 500, per: 'মাস', active: 11, on: true },
    { id: 'sms', name: 'SMS credit', price: 0.35, per: 'SMS', active: 63, on: true },
    { id: 'whatsapp', name: 'WhatsApp credit', price: 0.9, per: 'মেসেজ', active: 19, on: true },
    { id: 'learning', name: 'Learning Center', price: 200, per: 'মাস', active: 7, on: true },
    { id: 'accounting', name: 'Advanced Accounting', price: 400, per: 'মাস', active: 5, on: false },
    { id: 'sup_insights', name: 'Supplier Demand Insights', price: 1500, per: 'মাস', active: 2, on: true },
];

const invoices = [
    { id: 'SINV-2611-014', orgId: 'ph2', org: 'Lakeside Pharma', item: 'Enterprise — Nov', amount: 1500, status: 'paid', method: 'bKash', date: d(-8) },
    { id: 'SINV-2611-015', orgId: 'ph5', org: 'Tamanna Pharmacy', item: 'Pro + AI Scan — Nov', amount: 1300, status: 'paid', method: 'SSLCommerz', date: d(-7) },
    { id: 'SINV-2611-016', orgId: 'ph3', org: 'Popular Medicine Corner', item: 'Starter — Nov', amount: 500, status: 'due', method: '—', date: d(-2) },
    { id: 'SINV-2611-017', orgId: 'ph6', org: 'Sylhet Drug House', item: 'Pro — Nov', amount: 1000, status: 'overdue', method: '—', date: d(-12) },
    { id: 'SINV-2611-018', orgId: 'ph8', org: 'Khulna Medical Store', item: 'Pro + 2 outlets — Nov', amount: 1999, status: 'paid', method: 'Nagad', date: d(-5) },
    { id: 'SINV-2611-019', orgId: 'ph12', org: 'Barishal Medicine Hall', item: 'Pro — Nov', amount: 1000, status: 'due', method: '—', date: d(-1) },
    // a partner's shop (ptn1) — marking it paid gives the partner's 10% monthly share (lib/partnerEarnings.js)
    { id: 'SINV-2611-020', orgId: 'ph9', org: 'Bogura Health Pharmacy', item: 'Starter — Nov', amount: 500, status: 'due', method: '—', date: d(0) },
];

const coupons = [
    { id: 'c1', code: 'LAUNCH50', discount: '৫০% প্রথম মাস', uses: 38, limit: 100, expires: d(51), active: true },
    { id: 'c2', code: 'RANGPUR30', discount: '৩০% — ৩ মাস (Partner)', uses: 9, limit: 50, expires: d(80), active: true },
    { id: 'c3', code: 'EID2026', discount: '৳৩০০ ছাড়', uses: 120, limit: 120, expires: d(-30), active: false },
];

const credits = [
    { id: 'cr1', org: 'Shifa Pharmacy', amount: 200, reason: 'Referral qualified — Rahman Medicine Distribution প্রথম অর্ডার', at: at(-3, 12) },
    { id: 'cr2', org: 'Tamanna Pharmacy', amount: 500, reason: 'Service downtime compensation (Oct 14)', at: at(-20, 16) },
];

const verifications = [
    // licenceNo / issued / licenceExpiry = what the shop typed (Admin checks them against the paper before approving)
    { id: 'VR-301', kind: 'pharmacy', name: 'Cumilla Care Pharmacy', orgId: 'ph10', ref: 'Drug Licence DL-CUM-05531', licenceNo: 'DL-CUM-05531', issued: d(-700), licenceExpiry: d(395), docs: ['drug-licence.jpg', 'trade-licence.pdf', 'pharmacist-cert.jpg'], at: at(-1, 15), status: 'pending' },
    { id: 'VR-302', kind: 'pharmacy', name: 'Padma Pharmacy', orgId: 'ph7', ref: 'Drug Licence DL-RAJ-07765', licenceNo: 'DL-RAJ-07765', docs: ['drug-licence.jpg', 'trade-licence.jpg'], at: at(0, 9), status: 'pending' },
    { id: 'VR-303', kind: 'supplier', name: 'Rahman Medicine Distribution', ref: 'Wholesale DL-WHL-DHK-4471 · Trade TRAD/DNCC/118822', docs: ['wholesale-licence.pdf', 'trade-licence.pdf', 'owner-photo.jpg'], at: at(-2, 11), status: 'pending' },
    { id: 'VR-304', kind: 'supplier', name: 'Karim Enterprise', ref: 'Wholesale DL-WHL-DHK-5120', docs: ['wholesale-licence.jpg'], at: at(0, 11), status: 'pending' },
    { id: 'VR-305', kind: 'doctor', name: 'Dr. Sabbir Hossain', ref: 'BMDC A-71234 · MBBS (DMC)', docs: ['bmdc-certificate.pdf', 'mbbs-certificate.pdf'], at: at(-1, 20), status: 'pending' },
    { id: 'VR-306', kind: 'doctor', name: 'Dr. Rumana Islam', ref: 'BMDC A-52980 · FCPS (Dermatology)', docs: ['bmdc-certificate.pdf', 'fcps.pdf'], at: at(0, 8), status: 'pending' },
    { id: 'VR-290', kind: 'pharmacy', name: 'Barishal Medicine Hall', orgId: 'ph12', ref: 'Drug Licence DL-BAR-03374', docs: ['drug-licence.jpg'], at: at(-30, 10), status: 'approved' },
];

const submissions = [
    { id: 'MS-41', type: 'medicine', name: 'Tofen 1 mg', detail: 'Ketotifen 1 mg Tablet · Beximco · 10×10 (ফার্মেসি নিজে লিখেছে)', from: 'Shifa Pharmacy', at: at(-1, 19) },
    { id: 'MS-42', type: 'unit', name: 'Pouch', detail: 'Custom unit — ORS/স্যাশে বান্ডেল বিক্রির জন্য (১ Pouch = ৫ Sachet)', from: 'Rahman Pharmacy, Mithapukur', at: at(-2, 14) },
    { id: 'MS-43', type: 'medicine', name: 'Napa500mg Tab', detail: 'Paracetamol 500 mg Tablet · Beximco — সম্ভাব্য duplicate', from: 'Maa Pharmacy', at: at(0, 9), duplicateOf: 1 },
    { id: 'MS-44', type: 'medicine', name: 'Rupa 10 Syrup', detail: 'Rupatadine 1 mg/ml · 60 ml · Incepta', from: 'Tamanna Pharmacy', at: at(-3, 12) },
];

const globalMedicines = [
    // nameBn / genericBn / aliases: Bangla pronunciation + common spellings (admin edits them in Medicine Master).
    // g6, g9, g10 are left without nameBn on purpose — the "বাংলা নাম নেই" filter demo.
    { id: 'g1', brand: 'Ace 500', nameBn: 'এইস ৫০০', aliases: ['ace', 'এস'], generic: 'Paracetamol', genericBn: 'প্যারাসিটামল', strength: '500 mg', form: 'Tablet', company: 'Square', mrp: 1.2, dgda: true },
    { id: 'g2', brand: 'Losectil 20', nameBn: 'লোসেকটিল ২০', aliases: ['losec', 'লোসেক'], generic: 'Omeprazole', genericBn: 'ওমিপ্রাজল', strength: '20 mg', form: 'Capsule', company: 'Eskayef', mrp: 5.5, dgda: true },
    { id: 'g3', brand: 'Alatrol 10', nameBn: 'অ্যালাট্রল ১০', aliases: ['alatrole', 'এলাট্রল'], generic: 'Cetirizine', genericBn: 'সেটিরিজিন', strength: '10 mg', form: 'Tablet', company: 'Square', mrp: 3, dgda: true },
    { id: 'g4', brand: 'Amdocal 5', nameBn: 'অ্যামডোকাল ৫', aliases: ['amdocal', 'এমডোকাল'], generic: 'Amlodipine', genericBn: 'অ্যামলোডিপিন', strength: '5 mg', form: 'Tablet', company: 'Beximco', mrp: 6, dgda: true },
    { id: 'g5', brand: 'Osartil 50', nameBn: 'ওসারটিল ৫০', aliases: ['osartil'], generic: 'Losartan Potassium', genericBn: 'লোসারটান পটাসিয়াম', strength: '50 mg', form: 'Tablet', company: 'Incepta', mrp: 8, dgda: true },
    { id: 'g6', brand: 'Cef-3 200', generic: 'Cefixime', strength: '200 mg', form: 'Capsule', company: 'Square', mrp: 35, dgda: true },
    { id: 'g7', brand: 'Filmet 400', nameBn: 'ফিলমেট ৪০০', aliases: ['filmet', 'flagyl'], generic: 'Metronidazole', genericBn: 'মেট্রোনিডাজল', strength: '400 mg', form: 'Tablet', company: 'Beximco', mrp: 1.6, dgda: true },
    { id: 'g8', brand: 'Zimax 500', nameBn: 'জিম্যাক্স ৫০০', aliases: ['zimax', 'zimex'], generic: 'Azithromycin', genericBn: 'অ্যাজিথ্রোমাইসিন', strength: '500 mg', form: 'Tablet', company: 'Healthcare', mrp: 40, dgda: true },
    { id: 'g9', brand: 'Tusca Plus', generic: 'Dextromethorphan + Guaifenesin', strength: '100 ml', form: 'Syrup', company: 'Beximco', mrp: 85, dgda: true },
    { id: 'g10', brand: 'Rivotril 0.5', generic: 'Clonazepam', strength: '0.5 mg', form: 'Tablet', company: 'Radiant', mrp: 9, dgda: true, controlled: true },
];

const generics = [
    { id: 'gn1', name: 'Paracetamol', cls: 'Analgesic / Antipyretic' },
    { id: 'gn2', name: 'Omeprazole', cls: 'Proton pump inhibitor' },
    { id: 'gn3', name: 'Esomeprazole', cls: 'Proton pump inhibitor' },
    { id: 'gn4', name: 'Fexofenadine', cls: 'Antihistamine' },
    { id: 'gn5', name: 'Montelukast', cls: 'Leukotriene antagonist' },
    { id: 'gn6', name: 'Azithromycin', cls: 'Macrolide antibiotic' },
    { id: 'gn7', name: 'Metformin', cls: 'Biguanide (Antidiabetic)' },
    { id: 'gn8', name: 'Bisoprolol', cls: 'Beta blocker' },
    { id: 'gn9', name: 'Cetirizine', cls: 'Antihistamine' },
    { id: 'gn10', name: 'Amlodipine', cls: 'Calcium channel blocker' },
    { id: 'gn11', name: 'Clonazepam', cls: 'Benzodiazepine (Controlled)' },
];

const manufacturers = [
    { id: 'mf1', name: 'Beximco Pharmaceuticals', short: 'Beximco', products: 412 },
    { id: 'mf2', name: 'Square Pharmaceuticals', short: 'Square', products: 538 },
    { id: 'mf3', name: 'Incepta Pharmaceuticals', short: 'Incepta', products: 497 },
    { id: 'mf4', name: 'Renata Limited', short: 'Renata', products: 301 },
    { id: 'mf5', name: 'The ACME Laboratories', short: 'ACME', products: 288 },
    { id: 'mf6', name: 'Healthcare Pharmaceuticals', short: 'Healthcare', products: 215 },
    { id: 'mf7', name: 'Eskayef Pharmaceuticals', short: 'Eskayef', products: 260 },
    { id: 'mf8', name: 'SMC Enterprise', short: 'SMC', products: 42 },
    { id: 'mf9', name: 'ACI Limited', short: 'ACI', products: 190 },
    // more of the usual Bangladeshi companies (owner 2026-11-25: Admin keeps every company so all places use one name;
    // the real build loads the full DGDA manufacturer list)
    { id: 'mf10', name: 'Opsonin Pharma', short: 'Opsonin', products: 240 },
    { id: 'mf11', name: 'Radiant Pharmaceuticals', short: 'Radiant', products: 180 },
    { id: 'mf12', name: 'Aristopharma', short: 'Aristopharma', products: 230 },
    { id: 'mf13', name: 'Drug International', short: 'Drug International', products: 260 },
    { id: 'mf14', name: 'The IBN SINA Pharmaceutical', short: 'Ibn Sina', products: 210 },
    { id: 'mf15', name: 'Popular Pharmaceuticals', short: 'Popular', products: 190 },
    { id: 'mf16', name: 'Beacon Pharmaceuticals', short: 'Beacon', products: 140 },
    { id: 'mf17', name: 'General Pharmaceuticals', short: 'General', products: 200 },
    { id: 'mf18', name: 'Navana Pharmaceuticals', short: 'Navana', products: 120 },
    { id: 'mf19', name: 'Orion Pharma', short: 'Orion', products: 110 },
    { id: 'mf20', name: 'Sanofi Bangladesh', short: 'Sanofi', products: 60 },
    { id: 'mf21', name: 'Novartis (Bangladesh)', short: 'Novartis', products: 45 },
    { id: 'mf22', name: 'GlaxoSmithKline Bangladesh', short: 'GSK', products: 40 },
    { id: 'mf23', name: 'Sun Pharmaceutical (Bangladesh)', short: 'Sun Pharma', products: 90 },
    { id: 'mf24', name: 'Ziska Pharmaceuticals', short: 'Ziska', products: 150 },
    { id: 'mf25', name: 'Globe Pharmaceuticals', short: 'Globe', products: 130 },
    { id: 'mf26', name: 'Delta Pharma', short: 'Delta', products: 100 },
    { id: 'mf27', name: 'Unimed Unihealth', short: 'Unimed', products: 95 },
];

const forms = ['Tablet', 'Capsule', 'Chewable Tablet', 'Syrup', 'Suspension', 'Injection', 'Cream', 'Ointment', 'Eye Drops', 'Inhaler', 'Sachet', 'Liquid'];

const units = [
    { id: 'u1', name: 'Box', kind: 'pack', scope: 'global' },
    { id: 'u2', name: 'Strip', kind: 'pack', scope: 'global' },
    { id: 'u3', name: 'Tablet', kind: 'base', scope: 'global' },
    { id: 'u4', name: 'Capsule', kind: 'base', scope: 'global' },
    { id: 'u5', name: 'Bottle', kind: 'base', scope: 'global' },
    { id: 'u6', name: 'Carton', kind: 'pack', scope: 'global' },
    { id: 'u7', name: 'Sachet', kind: 'base', scope: 'global' },
    { id: 'u8', name: 'Vial', kind: 'base', scope: 'global' },
    { id: 'u9', name: 'Tube', kind: 'base', scope: 'global' },
];

const packTemplates = [
    { id: 'pt1', name: 'Tablet 10×10', levels: 'Box 100 → Strip 10 → Tablet 1' },
    { id: 'pt2', name: 'Capsule 10×10', levels: 'Box 100 → Strip 10 → Capsule 1' },
    { id: 'pt3', name: 'Tablet 5×10', levels: 'Box 50 → Strip 10 → Tablet 1' },
    { id: 'pt4', name: 'Antibiotic 4×3', levels: 'Box 12 → Strip 3 → Tablet 1' },
    { id: 'pt5', name: 'Syrup carton 24', levels: 'Carton 24 → Bottle 1' },
    { id: 'pt6', name: 'Sachet box 20', levels: 'Box 20 → Sachet 1' },
];

const mrpQueue = [
    { id: 'MRP-11', medicineId: 1, name: 'Napa 500', oldMrp: 1.2, newMrp: 1.5, source: 'DGDA price notice — Nov 2026', status: 'pending' },
    { id: 'MRP-12', medicineId: 3, name: 'Seclo 20', oldMrp: 6, newMrp: 7, source: 'Square price list (manufacturer)', status: 'pending' },
    { id: 'MRP-13', medicineId: 9, name: 'Comet 500', oldMrp: 4, newMrp: 4.5, source: 'DGDA price notice — Nov 2026', status: 'pending' },
];

const dgdaImports = [
    { id: 'DG-07', file: 'DGDA_registered_allopathic_Oct2026.xlsx', rows: 31240, added: 212, changed: 58, at: at(-25, 22), status: 'applied' },
];

const locations = [
    {
        id: 'dv-dhk', name: 'Dhaka', type: 'division',
        children: [
            {
                id: 'ds-dhk', name: 'Dhaka', type: 'district',
                children: [
                    { id: 'up-mir', name: 'Mirpur', type: 'upazila', children: [
                        { id: 'ar-m10', name: 'Mirpur 10', type: 'area', children: [] },
                        { id: 'ar-m11', name: 'Mirpur 11', type: 'area', children: [] },
                        { id: 'ar-m2', name: 'Mirpur 2', type: 'area', children: [] },
                        { id: 'ar-pal', name: 'Pallabi', type: 'area', children: [] },
                        { id: 'ar-m1', name: 'Mirpur 1', type: 'area', children: [] },
                        { id: 'ar-kal', name: 'Kallyanpur', type: 'area', children: [] },
                        { id: 'ar-kaz', name: 'Kazipara', type: 'area', children: [] },
                    ] },
                    { id: 'up-dhn', name: 'Dhanmondi', type: 'upazila', children: [
                        { id: 'ar-d27', name: 'Road 27', type: 'area', children: [] },
                        { id: 'ar-jig', name: 'Jigatola', type: 'area', children: [] },
                    ] },
                    { id: 'up-utt', name: 'Uttara', type: 'upazila', children: [{ id: 'ar-s7', name: 'Sector 7', type: 'area', children: [] }] },
                ],
            },
            { id: 'ds-gaz', name: 'Gazipur', type: 'district', children: [{ id: 'up-ton', name: 'Tongi', type: 'upazila', children: [] }] },
        ],
    },
    {
        id: 'dv-rng', name: 'Rangpur', type: 'division',
        children: [
            {
                id: 'ds-rng', name: 'Rangpur', type: 'district',
                children: [
                    { id: 'up-mit', name: 'Mithapukur', type: 'upazila', children: [
                        { id: 'ar-stn', name: 'Station Market', type: 'area', children: [] },
                        { id: 'ar-jai', name: 'Jaigirhat', type: 'area', children: [] },
                    ] },
                    { id: 'up-rsd', name: 'Rangpur Sadar', type: 'upazila', children: [
                        { id: 'ar-jah', name: 'Jahaj Company Mor', type: 'area', children: [] },
                        { id: 'ar-mod', name: 'Modern Mor', type: 'area', children: [] },
                    ] },
                    { id: 'up-pir', name: 'Pirganj', type: 'upazila', children: [] },
                ],
            },
            { id: 'ds-din', name: 'Dinajpur', type: 'district', children: [] },
        ],
    },
    {
        id: 'dv-ctg', name: 'Chattogram', type: 'division',
        children: [{ id: 'ds-ctg', name: 'Chattogram', type: 'district', children: [{ id: 'up-kot', name: 'Kotwali', type: 'upazila', children: [{ id: 'ar-gec', name: 'GEC Mor', type: 'area', children: [] }] }] }],
    },
];

// Every name in one list per place (lib/locations.js): Bangla + other spellings, and where the place is. The real build
// fills divisions → unions from the official BBS list (with codes) — never typed by hand; villages / bazars grow from use.
const LOC_NAMES = {
    'dv-dhk': ['ঢাকা', [], [23.8103, 90.4125]], 'ds-dhk': ['ঢাকা', ['Dacca'], [23.8103, 90.4125]],
    'up-mir': ['মিরপুর', [], [23.8042, 90.3667]], 'ar-m10': ['মিরপুর ১০', ['Mirpur-10', 'মিরপুর-১০'], [23.8069, 90.3687]],
    'ar-m11': ['মিরপুর ১১', ['Mirpur-11'], [23.8195, 90.3654]], 'ar-m2': ['মিরপুর ২', ['Mirpur-2'], [23.8053, 90.3591]],
    'ar-m1': ['মিরপুর ১', ['Mirpur-1'], [23.7957, 90.3537]], 'ar-pal': ['পল্লবী', ['Pallobi'], [23.8263, 90.3648]],
    'ar-kaz': ['কাজীপাড়া', ['Kazipara Bazar'], [23.7985, 90.3735]], 'ar-kal': ['কল্যাণপুর', ['Kalyanpur'], [23.7818, 90.3612]],
    'up-dhn': ['ধানমন্ডি', ['Dhanmondi'], null], 'ar-d27': ['রোড ২৭', [], null], 'ar-jig': ['জিগাতলা', [], null],
    'up-utt': ['উত্তরা', [], null], 'ar-s7': ['সেক্টর ৭', ['Uttara Sector 7'], null],
    'ds-gaz': ['গাজীপুর', [], null], 'up-ton': ['টঙ্গী', ['Tongi'], null],
    'dv-rng': ['রংপুর', [], [25.7439, 89.2752]], 'ds-rng': ['রংপুর', [], [25.7439, 89.2752]],
    'up-mit': ['মিঠাপুকুর', ['Mithapukur'], [25.5552, 89.2789]], 'ar-stn': ['স্টেশন বাজার', ['Station Market'], null], 'ar-jai': ['জায়গীরহাট', [], null],
    'up-rsd': ['রংপুর সদর', [], null], 'ar-jah': ['জাহাজ কোম্পানি মোড়', [], null], 'ar-mod': ['মডার্ন মোড়', [], null], 'up-pir': ['পীরগঞ্জ', [], null],
    'ds-din': ['দিনাজপুর', [], null],
    'dv-ctg': ['চট্টগ্রাম', ['Chittagong'], [22.3569, 91.7832]], 'ds-ctg': ['চট্টগ্রাম', ['Chittagong'], [22.3569, 91.7832]],
    'up-kot': ['কোতোয়ালী', ['Kotwali'], null], 'ar-gec': ['জিইসি মোড়', ['GEC'], null],
};
const withNames = (nodes) =>
    nodes.map((n) => {
        const [bn, aliases = [], ll] = LOC_NAMES[n.id] || [];
        return {
            ...n,
            names: [...(bn ? [{ locale: 'bn', name: bn }] : []), ...aliases.map((a) => ({ kind: 'alias', name: a }))],
            ...(ll ? { lat: ll[0], lng: ll[1] } : {}),
            children: withNames(n.children || []),
        };
    });

const zones = [
    { id: 'z1', name: 'Mirpur Zone', areas: ['Mirpur 10', 'Mirpur 11', 'Mirpur 2', 'Pallabi', 'Kazipara'], pharmacies: 127 },
    { id: 'z2', name: 'Rangpur North', areas: ['Station Market', 'Jaigirhat', 'Pirganj'], pharmacies: 64 },
];

const unclaimedSuppliers = [
    { id: 'us1', name: 'ABC Distributor', phone: '01711-552233', area: 'Mirpur, Dhaka', mentions: 27, areas: 4, purchases: 138, lastActivity: d(-1), score: 'High', status: 'not_contacted', source: 'Pharmacy Added Supplier', consent: false, dnc: false },
    { id: 'us2', name: 'Karim Enterprise', phone: '01911-778899', area: 'Kazipara, Dhaka', mentions: 9, areas: 2, purchases: 61, lastActivity: d(-3), score: 'High', status: 'invitation_sent', source: 'Pharmacy Added Supplier', consent: false, dnc: false },
    { id: 'us3', name: 'Mithapukur Medicine Agency', phone: '01721-334411', area: 'Mithapukur, Rangpur', mentions: 6, areas: 1, purchases: 44, lastActivity: d(-5), score: 'Medium', status: 'contacted', source: 'Sales Rep', consent: true, dnc: false },
    { id: 'us4', name: 'SMC Area Dealer', phone: '01555-667788', area: 'Mirpur, Dhaka', mentions: 4, areas: 1, purchases: 19, lastActivity: d(-12), score: 'Medium', status: 'discovered', source: 'Pharmacy Added Supplier', consent: false, dnc: false },
    { id: 'us5', name: 'XYZ Supplier', phone: '01633-221100', area: 'Bogura', mentions: 1, areas: 1, purchases: 2, lastActivity: d(-210), score: 'Low', status: 'discovered', source: 'Pharmacy Added Supplier', consent: false, dnc: true },
];

const unclaimedPharmacies = [
    { id: 'up1', name: 'Maa Pharmacy', phone: '01844-000444', area: 'Kazipara, Dhaka', addedBy: 3, lastTxn: d(-12), score: 'High', status: 'not_contacted', source: 'Supplier Added Pharmacy', consent: false, dnc: false },
    { id: 'up2', name: 'Bismillah Drug House', phone: '01855-000555', area: 'Pallabi, Dhaka', addedBy: 2, lastTxn: d(-8), score: 'Medium', status: 'contacted', source: 'Supplier Added Pharmacy', consent: false, dnc: false },
    { id: 'up3', name: 'Jaigirhat Pharmacy', phone: '01722-101010', area: 'Jaigirhat, Mithapukur', addedBy: 2, lastTxn: d(-4), score: 'Medium', status: 'discovered', source: 'Supplier Added Pharmacy', consent: false, dnc: false },
    { id: 'up4', name: 'Sheba Medicine Corner', phone: '01733-909090', area: 'Uttara Sector 7', addedBy: 1, lastTxn: d(-90), score: 'Low', status: 'discovered', source: 'Admin Added', consent: false, dnc: false },
];

const duplicates = [
    { id: 'dp1', kind: 'supplier', a: { name: 'Rahman Medicine', phone: '01712-345678', count: 13 }, b: { name: 'Rahman Enterprise', phone: '01712-345678', count: 4 }, reason: 'একই phone', status: 'open' },
    { id: 'dp2', kind: 'supplier', a: { name: 'ABC Distributor', phone: '01711-552233', count: 27 }, b: { name: 'A.B.C Pharma Distributors', phone: '01711-552233', count: 2 }, reason: 'একই phone + নাম কাছাকাছি', status: 'open' },
    { id: 'dp3', kind: 'pharmacy', a: { name: 'Maa Pharmacy', phone: '01844-000444', count: 3 }, b: { name: 'Maa Pharma (Kazipara)', phone: '01844-000445', count: 1 }, reason: 'নাম + এলাকা মিল (phone আলাদা)', status: 'open' },
];

const claims = [
    { id: 'CL-21', kind: 'supplier', name: 'Rahman Medicine Distribution', phone: '01712-345678', matched: 12, otp: true, status: 'pending', at: at(0, 9) },
    { id: 'CL-20', kind: 'pharmacy', name: 'Lakeside Pharma', phone: '01833-000333', matched: 2, otp: true, status: 'approved', at: at(-9, 13) },
];

const invitations = [
    { id: 'IV-88', from: 'Shifa Pharmacy', to: 'Karim Enterprise', toKind: 'supplier', channel: 'SMS', at: at(-2, 12), status: 'opened' },
    { id: 'IV-87', from: 'Rahman Medicine Distribution', to: 'New Life Pharmacy', toKind: 'pharmacy', channel: 'WhatsApp', at: at(-5, 17), status: 'sent' },
    { id: 'IV-80', from: 'Lakeside Pharma', to: 'ABC Pharma Distributor', toKind: 'supplier', channel: 'SMS', at: at(-30, 11), status: 'registered' },
];

const referrals = [
    { id: 'RF-9', referrer: 'Shifa Pharmacy', referred: 'Rahman Medicine Distribution', stage: 'First transaction', qualified: true, reward: '৳200 credit + Supplier 30-day Pro trial', granted: true },
    { id: 'RF-10', referrer: 'Lakeside Pharma', referred: 'ABC Pharma Distributor', stage: 'First transaction', qualified: true, reward: '৳200 credit + Supplier 30-day Pro trial', granted: false },
    { id: 'RF-11', referrer: 'Shifa Pharmacy', referred: 'Karim Enterprise', stage: 'Registered (verify বাকি)', qualified: false, reward: '—', granted: false },
];

const disputes = [
    { id: 'DS-14', type: 'consultation', ref: 'AP-903', party: 'Rokeya Begum ↔ Dr. Mahmudul Hasan', issue: 'ভিডিও কল ৩ মিনিটে কেটে গেছে, ফি কেটেছে', amount: 500, status: 'open', at: at(0, 9) },
    { id: 'DS-13', type: 'order', ref: 'ORD-497', party: 'Rokeya Begum ↔ Shifa Pharmacy', issue: '১ স্ট্রিপ কম পেয়েছি', amount: 28, status: 'open', at: at(-1, 18) },
    { id: 'DS-11', type: 'order', ref: 'ORD-470', party: 'Jamal Uddin ↔ Lakeside Pharma', issue: 'দেরিতে ডেলিভারি', amount: 60, status: 'resolved', resolution: 'Delivery charge refund', at: at(-6, 12) },
];

const refunds = [
    { id: 'RFD-31', ref: 'AP-880', to: 'Abul Kashem', amount: 700, method: 'bKash', reason: 'ডাক্তার অনুপস্থিত', status: 'pending' },
    { id: 'RFD-30', ref: 'ORD-466', to: 'Nasrin Akter', amount: 40, method: 'bKash', reason: 'Delivery charge', status: 'done' },
];

// Doctor-booking commission / booking fees are NOT here — they live in adm_fees (Admin → "ফি ও প্ল্যান").
const commissionRules = [
    { id: 'cm3', scope: 'Online medicine order', rate: 3, base: 'অর্ডারের দাম', payer: 'ফার্মেসি' },
    // partner earnings (lib/partnerEarnings.js reads these two rates; 12 months + target slabs are fixed there)
    { id: 'cm4', scope: 'পার্টনার — নতুন দোকান', rate: 30, base: 'দোকানের প্রথম মাসের প্ল্যানের টাকা (একবার)', payer: 'প্ল্যাটফর্ম' },
    { id: 'cm5', scope: 'পার্টনার — মাসিক ভাগ', rate: 10, base: 'সেই দোকানের পরের প্রতি মাসের প্ল্যানের টাকা (প্রথম ১২ মাস)', payer: 'প্ল্যাটফর্ম' },
];

const settlements = [
    { id: 'STL-61', payee: 'Dr. Mahmudul Hasan', kind: 'doctor', period: '১–৭ নভেম্বর', gross: 12400, commission: 1240, net: 11160, method: 'bKash', status: 'pending' },
    { id: 'STL-62', payee: 'Dr. Nusrat Jahan', kind: 'doctor', period: '১–৭ নভেম্বর', gross: 9600, commission: 960, net: 8640, method: 'Bank', status: 'pending' },
    { id: 'STL-63', payee: 'Shifa Pharmacy', kind: 'pharmacy', period: '১–৭ নভেম্বর', gross: 6820, commission: 205, net: 6615, method: 'bKash', status: 'paid' },
];

const aiProviders = [
    // order / tasks / monthly budget (৳) / used / key's last 4 (নমুনা) — lib/ai/providers.js; the key itself only in the server vault
    { id: 'ai1', name: 'Anthropic Claude', use: 'মূল — চ্যাট, সারাংশ, ছবি পড়া', model: 'claude (balanced tier)', on: true, primary: true, order: 1, tasks: ['chat', 'summary', 'vision'], budget: 15000, used: 9240, keyLast4: '7Qa2', status: 'ok' },
    { id: 'ai2', name: 'OpenAI', use: 'বিকল্প ১ — চ্যাট, সারাংশ', model: 'gpt (mini tier)', on: true, primary: false, order: 2, tasks: ['chat', 'summary'], budget: 6000, used: 410, keyLast4: 'm91X', status: 'ok' },
    { id: 'ai4', name: 'Google Gemini', use: 'বিকল্প ২ — চ্যাট ও ছবি', model: 'gemini (flash tier)', on: false, primary: false, order: 3, tasks: ['chat', 'vision'], budget: 4000, used: 0, keyLast4: '', status: 'ok' },
    { id: 'ai3', name: 'Google Cloud Vision', use: 'প্রেসক্রিপশন স্ক্যান (OCR)', model: 'document-text', on: true, primary: true, order: 4, tasks: ['ocr'], budget: 3000, used: 1180, keyLast4: 'Vx08', status: 'ok' },
];

const prompts = [
    { id: 'pr1', name: 'Rx Scan → structured items', version: 'v7', updated: d(-4), owner: 'Medicine team' },
    { id: 'pr2', name: 'Care intake — symptom questions (বাংলা)', version: 'v12', updated: d(-2), owner: 'Clinical team' },
    { id: 'pr3', name: 'Follow-up report summary', version: 'v3', updated: d(-15), owner: 'Clinical team' },
    { id: 'pr4', name: 'Medicine search — Banglish to brand', version: 'v5', updated: d(-9), owner: 'Medicine team' },
];

const redFlags = [
    { id: 'rf1', text: 'শ্বাসকষ্ট / ঠোঁট নীল হয়ে যাওয়া', action: 'Emergency — নিকটস্থ হাসপাতালে', level: 'red', on: true },
    { id: 'rf2', text: 'বুকে ব্যথা যা হাত/চোয়ালে ছড়ায়', action: 'Emergency — হাসপাতালে', level: 'red', on: true },
    { id: 'rf3', text: 'শিশুর খিঁচুনি বা অজ্ঞান', action: 'Emergency — হাসপাতালে', level: 'red', on: true },
    { id: 'rf4', text: 'জ্বর ৩ দিনের বেশি + বমি / প্রস্রাব কম', action: 'আজই ডাক্তার দেখান', level: 'yellow', on: true },
    { id: 'rf5', text: 'গর্ভাবস্থায় রক্তপাত', action: 'Emergency — হাসপাতালে', level: 'red', on: true },
    { id: 'rf6', text: 'কালো পায়খানা / রক্তবমি', action: 'Emergency — হাসপাতালে', level: 'red', on: true },
];

const aiUsage = [
    { id: 'au1', tenant: 'Lakeside Pharma', scans: 610, chats: 920, cost: 1840 },
    { id: 'au2', tenant: 'Khulna Medical Store', scans: 205, chats: 140, cost: 520 },
    { id: 'au3', tenant: 'Tamanna Pharmacy', scans: 120, chats: 210, cost: 395 },
    { id: 'au4', tenant: 'Barishal Medicine Hall', scans: 64, chats: 33, cost: 160 },
    { id: 'au5', tenant: 'Shifa Pharmacy', scans: 42, chats: 118, cost: 186 },
    { id: 'au6', tenant: 'Dr. Mahmudul Hasan', scans: 0, chats: 260, cost: 230 },
];

const lowConfidence = [
    { id: 'lc1', tenant: 'Shifa Pharmacy', kind: 'Rx Scan', text: '"Tofen 1mg" → পড়েছে "Tofen 7mg"', confidence: 58, status: 'open' },
    { id: 'lc2', tenant: 'Tamanna Pharmacy', kind: 'Rx Scan', text: 'Dose "1+0+1" → পড়েছে "1+0+7"', confidence: 61, status: 'open' },
    { id: 'lc3', tenant: 'Rahman Pharmacy', kind: 'Care intake', text: 'Red-flag rule ও AI উত্তর মেলেনি (শ্বাসকষ্ট)', confidence: 49, status: 'open' },
];

const tickets = [
    { id: 'TK-301', org: 'Shifa Pharmacy', subject: 'POS প্রিন্টারে বাংলা ফন্ট ভেঙে যাচ্ছে', priority: 'high', status: 'open', at: at(0, 10), messages: [{ by: 'Hasan Ali', at: at(0, 10), text: 'Thermal printer-এ বাংলা লেখা বক্স দেখাচ্ছে।' }] },
    { id: 'TK-300', org: 'Popular Medicine Corner', subject: 'Opening stock import-এ ভুল', priority: 'medium', status: 'pending', at: at(-1, 15), messages: [{ by: 'Shamim Reza', at: at(-1, 15), text: 'Excel দিলাম, ৪০টা লাইন বাদ পড়েছে।' }, { by: 'Support', at: at(-1, 17), text: 'ফাইল দেখছি, unit কলাম খালি ছিল।' }] },
    { id: 'TK-298', org: 'Rahman Medicine Distribution', subject: 'Statement-এ ফার্মেসির confirmation আসছে না', priority: 'low', status: 'open', at: at(-2, 11), messages: [{ by: 'Rahman', at: at(-2, 11), text: 'Shifa Pharmacy এখনো confirm করেনি।' }] },
    { id: 'TK-290', org: 'Lakeside Pharma', subject: 'নতুন আউটলেট যোগ', priority: 'low', status: 'resolved', at: at(-7, 12), messages: [] },
];

const announcements = [
    { id: 'an1', title: 'নতুন: Supplier Network — সাপ্লায়ারকে সরাসরি Request পাঠান', audience: 'সব ফার্মেসি', at: at(-3, 10), status: 'published' },
    { id: 'an2', title: 'DGDA দাম বদল — Napa, Seclo, Comet', audience: 'সব ফার্মেসি', at: at(0, 8), status: 'draft' },
];

const onboarding = [
    { id: 'ob1', org: 'Shifa Pharmacy', owner: 'Rafiq (CS)', tasks: { catalog: true, stock: true, staff: true, supplier: true, firstSale: true, printer: false } },
    { id: 'ob2', org: 'Padma Pharmacy', owner: 'Rafiq (CS)', tasks: { catalog: true, stock: false, staff: false, supplier: false, firstSale: false, printer: false } },
    { id: 'ob3', org: 'Cumilla Care Pharmacy', owner: 'Mitu (CS)', tasks: { catalog: true, stock: true, staff: false, supplier: false, firstSale: true, printer: true } },
];

const modules = [
    { id: 'pos', name: 'POS & Sales', type: 'core', on: true },
    { id: 'inventory', name: 'Inventory & Batch', type: 'core', on: true },
    { id: 'supplier_network', name: 'Supplier Network', type: 'pro', on: true },
    { id: 'stock_network', name: 'Stock Network (P2P)', type: 'pro', on: true },
    { id: 'online_orders', name: 'Online Orders', type: 'pro', on: true },
    { id: 'doctor_portal', name: 'Doctor Portal', type: 'phase 3', on: true },
    { id: 'patient_portal', name: 'Patient Portal', type: 'phase 3', on: true },
    { id: 'ai_scan', name: 'AI Scan (Add-on)', type: 'addon', on: true },
    { id: 'ai_care', name: 'AI Care Assistant (Add-on)', type: 'addon', on: true },
    { id: 'offline_pos', name: 'Offline POS', type: 'beta', on: false },
    { id: 'community', name: 'Community', type: 'later', on: false },
];

const adminUsers = [
    { id: 'au1', name: 'Nadia Islam', email: 'nadia@care.example', role: 'Super Admin', active: true },
    { id: 'au2', name: 'Rafiq Hasan', email: 'rafiq@care.example', role: 'Support', active: true },
    { id: 'au3', name: 'Dr. Shahana Parvin', email: 'shahana@care.example', role: 'Medicine Curator', active: true },
    { id: 'au4', name: 'Tanvir Kabir', email: 'tanvir@care.example', role: 'Finance', active: true },
    { id: 'au5', name: 'Mitu Akter', email: 'mitu@care.example', role: 'Support', active: false },
];

const gateways = [
    { id: 'gw1', kind: 'SMS', name: 'SSL Wireless', detail: 'Sender ID: CAREBD · masking', on: true },
    { id: 'gw2', kind: 'SMS', name: 'BulkSMSBD (fallback)', detail: 'Non-masking', on: true },
    { id: 'gw3', kind: 'Email', name: 'Amazon SES', detail: 'noreply@care.example', on: true },
    { id: 'gw4', kind: 'Payment', name: 'bKash Tokenized', detail: 'Merchant · Live', on: true },
    { id: 'gw5', kind: 'Payment', name: 'SSLCommerz', detail: 'Card / Nagad / Rocket · Live', on: true },
    { id: 'gw6', kind: 'Payment', name: 'Nagad Direct', detail: 'Sandbox', on: false },
    { id: 'gw7', kind: 'Security', name: 'Admin 2FA বাধ্যতামূলক', detail: 'TOTP / SMS OTP', on: true },
];

const audit = [
    { id: 'AU-1', at: at(0, 9, 12), actor: 'Rafiq Hasan (Support)', action: 'Support Access মেয়াদ শেষ', target: 'Popular Medicine Corner' },
    { id: 'AU-2', at: at(-1, 16, 40), actor: 'Dr. Shahana Parvin (Curator)', action: 'Medicine merged', target: 'Seclo-20 → Seclo 20' },
    { id: 'AU-3', at: at(-1, 11, 5), actor: 'Tanvir Kabir (Finance)', action: 'Coupon তৈরি', target: 'RANGPUR30' },
];

const jobs = [
    { id: 'jb1', name: 'sms-send', pending: 12, failed: 1, rate: '40/মিনিট', health: 'ok' },
    { id: 'jb2', name: 'ai-rx-scan', pending: 3, failed: 0, rate: '6/মিনিট', health: 'ok' },
    { id: 'jb3', name: 'offline-pos-sync', pending: 0, failed: 0, rate: '—', health: 'ok' },
    { id: 'jb4', name: 'subscription-invoice', pending: 0, failed: 2, rate: 'দৈনিক', health: 'warn' },
    { id: 'jb5', name: 'followup-reminders', pending: 41, failed: 0, rate: '120/মিনিট', health: 'ok' },
];

const backups = [
    { id: 'bk1', at: at(0, 3), size: '2.4 GB', type: 'Nightly (full)', status: 'ok' },
    { id: 'bk2', at: at(-1, 3), size: '2.4 GB', type: 'Nightly (full)', status: 'ok' },
    { id: 'bk3', at: at(-2, 3), size: '2.3 GB', type: 'Nightly (full)', status: 'ok' },
];

const partners = [
    // code = the partner's referral code (signup link /#/join?as=pharmacy&ref=<code>)
    { id: 'ptn1', code: 'PTN-RP-0142', name: 'Mizanur Rahman', territory: 'Rangpur Sadar & Mithapukur', phone: '01717-889900', pharmacies: 2, kyc: 'verified', status: 'active' },
    { id: 'ptn2', code: 'PTN-BG-0157', name: 'Sadia Afrin', territory: 'Bogura Sadar', phone: '01727-445566', pharmacies: 1, kyc: 'pending', status: 'active' },
    { id: 'ptn3', code: 'PTN-CM-0163', name: 'Habibur Rahman', territory: 'Cumilla Sadar', phone: '01737-990011', pharmacies: 0, kyc: 'pending', status: 'pending' },
];

const revenueSeries = [
    { m: 'Jun', mrr: 18200, churn: 1, tenants: 31, ai: 1900 },
    { m: 'Jul', mrr: 22400, churn: 2, tenants: 38, ai: 2300 },
    { m: 'Aug', mrr: 27900, churn: 1, tenants: 45, ai: 2650 },
    { m: 'Sep', mrr: 33100, churn: 3, tenants: 52, ai: 2980 },
    { m: 'Oct', mrr: 39800, churn: 2, tenants: 60, ai: 3110 },
    { m: 'Nov', mrr: 44600, churn: 2, tenants: 66, ai: 3331 },
];

/* ---------- Supplier portal (supplier 1) ---------- */

const supProfile = {
    claimed: false,
    name: 'Rahman Medicine Distribution',
    code: 'SUP-000124',
    owner: 'Md. Mokhlesur Rahman',
    phone: '01712-345678',
    address: 'House 22, Road 3, Pallabi, Mirpur, Dhaka',
    licence: 'DL-WHL-DHK-4471',
    tradeLicence: 'TRAD/DNCC/118822',
    licenceExpiry: d(210),
    companies: ['Beximco', 'Square'],
    minOrder: 2000,
    credit: true,
    deliveryDays: 'শনি–বৃহস্পতি, দিনে ২ বার',
    notify: { newRequest: true, urgent: true, orderAccepted: true, payment: true, whatsapp: true, dailySummary: false },
};

const supRelationships = [
    ['Rahman Medicine', 'Shifa Pharmacy', 'Mirpur 10', 46],
    ['Rahman Medicine', 'Popular Medicine Corner', 'Mirpur 11', 31],
    ['Rahman Enterprise', 'Lakeside Pharma', 'Mirpur 2', 12],
    ['Rahman Distributor', 'Maa Pharmacy', 'Kazipara', 22],
    ['Rahman Medicine', 'Bismillah Drug House', 'Pallabi', 9],
    ['Rahman Bhai (Square)', 'New Life Pharmacy', 'Mirpur 12', 5],
    ['Rahman Medicine Dist.', 'Al-Madina Pharmacy', 'Pallabi', 17],
    ['Rahman Pharma', 'Sheba Medicine Corner', 'Mirpur 1', 3],
    ['Rahman Medicine', 'Janata Pharmacy', 'Mirpur 6', 14],
    ['Rahman Enterprise', 'Care Point Pharmacy', 'Kazipara', 7],
    ['Rahman Medicine', 'Nabil Drug House', 'Mirpur 11', 11],
    ['Rahman Supplier', 'Ma-Moni Pharmacy', 'Pallabi', 4],
].map(([savedAs, pharmacy, area, purchases], i) => ({ id: `rl${i + 1}`, savedAs, pharmacy, area, purchases, phoneMatch: i !== 7, linked: false }));

const supCatalog = medicines
    .filter((m) => ['Beximco', 'Square'].includes(m.company))
    .map((m) => ({ id: m.id, medicineId: m.id, rate: Math.round(m.cost * m.pack[0].base * 0.97), unit: m.pack[0].unit, available: m.id !== 11, minQty: 1 }));

// The sample bills' lines (which medicine, how many boxes, at what rate) so "কেনা-বেচার হিসাব" can say what sold to
// whom — the lines add up to the bill EXACTLY (dues / khata unchanged). Deterministic: same bill → same lines.
// takenBy = who took the order (MR / office) → the staff view. Real build: invoice_lines.
const SALE_MEDS = [1, 2, 3, 6, 8, 9, 12, 15].filter((id) => supCatalog.some((c) => c.medicineId === id));
const TAKERS = ['Sohel Rana', 'Kamrul Islam', 'Office'];
function billLines(amount, seed) {
    const pick = [0, 1, 2, 3].map((k) => SALE_MEDS[(seed * 3 + k * 5) % SALE_MEDS.length]).filter((v, i, a) => a.indexOf(v) === i);
    const rateOf = (id) => supCatalog.find((c) => c.medicineId === id).rate;
    const shares = [0.4, 0.3, 0.2, 0.1].slice(0, pick.length);
    const lines = [];
    let left = amount;
    pick.forEach((id, i) => {
        const rate = rateOf(id);
        if (i < pick.length - 1) {
            const qty = Math.max(1, Math.floor((amount * shares[i]) / rate));
            if (qty * rate >= left) return;
            lines.push({ medicineId: id, unit: 'Box', qty, rate });
            left -= qty * rate;
            return;
        }
        // last line takes what is left: a quantity that divides it near the list rate, else the closest at a paisa rate
        let qty = Math.max(1, Math.round(left / rate));
        for (let q = Math.max(1, qty - 3); q <= qty + 3; q++) if (left % q === 0 && Math.abs(left / q - rate) / rate < 0.15) qty = q;
        lines.push({ medicineId: id, unit: 'Box', qty, rate: Math.round((left / qty) * 100) / 100 });
    });
    return lines;
}

const supInvoices = [
    { id: 'SI-5521', outletId: 'o1', pharmacy: 'Shifa Pharmacy', amount: 12600, paid: 4000, at: at(-1, 16), poId: null },
    { id: 'SI-5518', outletId: 'o2', pharmacy: 'Popular Medicine Corner', amount: 9200, paid: 0, at: at(-3, 13), poId: null },
    { id: 'SI-5510', outletId: 'o4', pharmacy: 'Maa Pharmacy', amount: 12500, paid: 0, at: at(-12, 12), poId: null },
    { id: 'SI-5502', outletId: 'o1', pharmacy: 'Shifa Pharmacy', amount: 9900, paid: 0, at: at(-8, 11), poId: null },
    { id: 'SI-5499', outletId: 'o5', pharmacy: 'Bismillah Drug House', amount: 4300, paid: 0, at: at(-8, 15), poId: null },
];

// Older bills, already paid (bank, through the office) — a real distributor's month is lakhs, not one week's dues.
// Older than each shop's unpaid bills, so the due ages stay as they are; Lakeside / New Life left out (their order
// pattern is the "অর্ডার কমেছে" sample). Feeds লাভ-খরচ (supplierBooks.js) and the khata stays balanced.
const PAST_BILLS = [
    // this month (days ago, outlet, amount)
    [14, 'o1', 72400], [15, 'o2', 58600], [16, 'o4', 66300], [17, 'o1', 69800], [18, 'o5', 41200], [19, 'o2', 63500], [20, 'o4', 70900], [21, 'o1', 74600], [22, 'o5', 39800],
    // last month
    [26, 'o1', 76200], [28, 'o2', 61400], [30, 'o4', 68800], [32, 'o1', 79500], [35, 'o5', 44600], [38, 'o2', 66200], [41, 'o4', 71300], [44, 'o1', 77800], [47, 'o5', 42900], [50, 'o2', 64700],
];
const OUTLET_NAME = { o1: 'Shifa Pharmacy', o2: 'Popular Medicine Corner', o4: 'Maa Pharmacy', o5: 'Bismillah Drug House' };
const supPastBills = PAST_BILLS.map(([d, o, amount], i) => ({ id: `SI-${5400 - i}`, outletId: o, pharmacy: OUTLET_NAME[o], amount, paid: amount, at: at(-d, 12), poId: null }));
supInvoices.push(...supPastBills);
supInvoices.forEach((b, i) => Object.assign(b, { lines: billLines(b.amount, i + 1), takenBy: TAKERS[i % TAKERS.length], sample: true }));

const supCollections = [
    { id: 'COL-301', outletId: 'o1', pharmacy: 'Shifa Pharmacy', amount: 4000, method: 'Cash', by: 'Sohel Rana', at: at(-1, 18) },
    // the pharmacy's own ৳15,000 bank payment (stk_payments PAY-81, ref RMD-5311) as the supplier book holds it — the pair
    // a wrong-amount fix on either side moves together (fix_supplierPayment)
    { id: 'COL-302', outletId: 'o1', pharmacy: 'Shifa Pharmacy', amount: 15000, method: 'Bank', by: 'ফার্মেসি দিয়েছে', at: at(-1, 18, 20), ref: 'RMD-5311', fromPharmacy: true },
    { id: 'COL-298', outletId: 'o3', pharmacy: 'Lakeside Pharma', amount: 15000, method: 'Bank', by: 'Office', at: at(-6, 12) },
    ...supPastBills.map((b, i) => ({ id: `COL-${200 - i}`, outletId: b.outletId, pharmacy: b.pharmacy, amount: b.amount, method: 'Bank', by: 'Office', at: new Date(new Date(b.at).getTime() + 3 * 864e5).toISOString() })),
];

const supVisits = [
    { id: 'VS-71', mrId: 'mr1', outlet: 'Shifa Pharmacy', at: at(-7, 10, 30), note: 'Napa Extra-র চাহিদা বেশি, ২ বক্স নিতে চায়', order: 'Napa Extra 2 Box' },
    { id: 'VS-70', mrId: 'mr1', outlet: 'Popular Medicine Corner', at: at(-7, 11, 45), note: 'কালেকশন বাকি — শনিবার দেবে', order: '' },
    { id: 'VS-69', mrId: 'mr2', outlet: 'Maa Pharmacy', at: at(-7, 12, 10), note: 'প্ল্যাটফর্মে আসতে আগ্রহী — invite পাঠাতে বলেছে', order: 'Seclo 20 3 Box' },
];

const supDemandZones = [
    { zone: 'Mirpur 10', demand: 86 },
    { zone: 'Mirpur 11', demand: 64 },
    { zone: 'Pallabi', demand: 51 },
    { zone: 'Kazipara', demand: 38 },
    { zone: 'Mirpur 2', demand: 72 },
];

/* ---------- Partner portal ---------- */

const ptnProfile = {
    id: 'ptn1',
    name: 'Mizanur Rahman',
    code: 'PTN-RP-0142',
    phone: '01717-889900',
    territory: 'Rangpur Sadar & Mithapukur',
    bkash: '01717-889900',
    joined: d(-120),
    target: 8,
    referral: 'https://care.example/r/PTN0142',
    kyc: { nid: 'done', photo: 'done', bkash: 'done', agreement: 'pending' },
};

const ob = (catalog, stock, staff, firstSale) => ({ catalog, stock, staff, firstSale });
const ptnLeads = [
    { id: 'LD-51', kind: 'pharmacy', name: 'Jaigirhat Pharmacy', owner: 'Shahidul Islam', phone: '01722-101010', area: 'Jaigirhat, Mithapukur', status: 'demo', at: at(-6, 11), nextVisit: d(1), notes: [{ at: at(-6, 11), text: 'প্রথম ভিজিট — খাতায় হিসাব রাখে, বাকি অনেক' }, { at: at(-2, 16), text: 'মোবাইলে POS ডেমো দেখালাম, ছেলেকে দিয়ে চালাবে' }], onboarding: ob(false, false, false, false) },
    { id: 'LD-50', kind: 'pharmacy', name: 'Modern Mor Pharmacy', owner: 'Abu Taher', phone: '01723-202020', area: 'Modern Mor, Rangpur', status: 'trial', at: at(-14, 10), nextVisit: d(2), notes: [{ at: at(-14, 10), text: 'Starter trial চালু করে দিলাম' }], onboarding: ob(true, true, false, false) },
    { id: 'LD-49', kind: 'pharmacy', name: 'Rahman Pharmacy', owner: 'Abdur Rahman', phone: '01712-998877', area: 'Station Market, Mithapukur', status: 'paid', at: at(-80, 12), paidAt: at(-70, 12), notes: [{ at: at(-70, 12), text: 'Starter plan — bKash-এ পেমেন্ট' }], onboarding: ob(true, true, true, true) },
    { id: 'LD-48', kind: 'pharmacy', name: 'Bogura Health Pharmacy', owner: 'Nurul Amin', phone: '01770-445566', area: 'Satmatha, Bogura', status: 'paid', at: at(-65, 12), paidAt: at(-58, 12), notes: [], onboarding: ob(true, true, true, true) },
    { id: 'LD-44', kind: 'pharmacy', name: 'Shapla Pharmacy', owner: 'Mominul Haque', phone: '01724-606060', area: 'Jahaj Company Mor, Rangpur', status: 'paid', at: at(-20, 11), paidAt: at(-5, 13), notes: [{ at: at(-5, 13), text: 'Starter — প্রথম মাসের বিল bKash-এ দিয়েছে' }], onboarding: ob(true, true, false, true) },
    { id: 'LD-47', kind: 'doctor', name: 'Md. Abdur Rahim (পল্লী চিকিৎসক)', owner: '—', phone: '01725-303030', area: 'Station Market, Mithapukur', status: 'contacted', at: at(-4, 15), nextVisit: d(3), notes: [{ at: at(-4, 15), text: 'Care Case ফিচার পছন্দ করেছেন — ফার্মেসির চেম্বারে বসেন' }] },
    { id: 'LD-46', kind: 'pharmacy', name: 'Pirganj Drug House', owner: 'Rezaul Karim', phone: '01726-404040', area: 'Pirganj, Rangpur', status: 'discovered', at: at(-1, 13), notes: [] },
    { id: 'LD-45', kind: 'doctor', name: 'Dr. Mosharraf Hossain', owner: '—', phone: '01727-505050', area: 'Jahaj Company Mor, Rangpur', status: 'discovered', at: at(-1, 17), notes: [] },
];

// lib/partnerEarnings.js: first = 30% of the first month (Starter ৳500 → ৳150) · monthly = 10% of each later month
// (৳50) for 12 months · target = slab bonus. Rahman paid 70 days ago (2 later months), Bogura 58 days ago (1).
const ptnCommissions = [
    { id: 'PC-12', kind: 'first', leadId: 'LD-49', phId: 'ph4', name: 'Rahman Pharmacy', plan: 'Starter', amount: 150, status: 'paid', at: at(-70, 12) },
    { id: 'PC-13', kind: 'monthly', leadId: 'LD-49', phId: 'ph4', name: 'Rahman Pharmacy', plan: 'Starter', amount: 50, status: 'approved', at: at(-40, 12) },
    { id: 'PC-14', kind: 'first', leadId: 'LD-48', phId: 'ph9', name: 'Bogura Health Pharmacy', plan: 'Starter', amount: 150, status: 'approved', at: at(-58, 12) },
    { id: 'PC-15', kind: 'monthly', leadId: 'LD-48', phId: 'ph9', name: 'Bogura Health Pharmacy', plan: 'Starter', amount: 50, status: 'approved', at: at(-28, 12) },
    { id: 'PC-17', kind: 'monthly', leadId: 'LD-49', phId: 'ph4', name: 'Rahman Pharmacy', plan: 'Starter', amount: 50, status: 'approved', at: at(-10, 12) },
    { id: 'PC-16', kind: 'first', leadId: 'LD-44', phId: 'ph13', name: 'Shapla Pharmacy', plan: 'Starter', amount: 150, status: 'pending', at: at(-5, 13) },
];

const ptnPayouts = [{ id: 'PO-P-7', amount: 150, method: 'bKash', to: '01717-889900', status: 'paid', at: at(-60, 15) }];

const ptnTeam = [
    { id: 'sa1', name: 'Rubel Mia', area: 'Pirganj', phone: '01728-111222', leads: 6, conversions: 1, active: true },
    { id: 'sa2', name: 'Shapla Khatun', area: 'Rangpur Sadar', phone: '01729-333444', leads: 4, conversions: 0, active: true },
];

/* ---------- Agent O additions: admin categories, area queue, triage protocols, SMS usage ---------- */

const categories = [
    { id: 'CAT-1', name: 'Pain & Fever', bn: 'ব্যথা ও জ্বর', parent: null, rxDefault: false, active: true },
    // regular: medicines of this group are taken every day for a long time → the counter asks "শেষ হওয়ার আগে জানাব?"
    { id: 'CAT-2', name: 'Gastric', bn: 'গ্যাস্ট্রিক / এসিডিটি', parent: null, rxDefault: false, active: true, regular: true },
    { id: 'CAT-3', name: 'Allergy', bn: 'অ্যালার্জি', parent: null, rxDefault: false, active: true },
    { id: 'CAT-4', name: 'Respiratory', bn: 'শ্বাসতন্ত্র', parent: null, rxDefault: true, active: true, regular: true },
    { id: 'CAT-5', name: 'Antibiotic', bn: 'অ্যান্টিবায়োটিক', parent: null, rxDefault: true, active: true },
    { id: 'CAT-6', name: 'Diabetes', bn: 'ডায়াবেটিস', parent: null, rxDefault: true, active: true, regular: true },
    { id: 'CAT-7', name: 'Cardiac', bn: 'হৃদরোগ ও প্রেসার', parent: null, rxDefault: true, active: true, regular: true },
    { id: 'CAT-8', name: 'Vitamin', bn: 'ভিটামিন ও সাপ্লিমেন্ট (গর্ভাবস্থার আয়রন / ফলিক)', parent: null, rxDefault: false, active: true, regular: true },
    { id: 'CAT-9', name: 'Gastro', bn: 'ডায়রিয়া / ORS', parent: null, rxDefault: false, active: true },
    { id: 'CAT-10', name: 'Neuro / Psychiatric', bn: 'স্নায়ু ও মানসিক', parent: null, rxDefault: true, active: true, controlled: true, regular: true },
    { id: 'CAT-11', name: 'Non-medicine', bn: 'নন-মেডিসিন (Savlon, ডায়াপার…)', parent: null, rxDefault: false, active: true },
    { id: 'CAT-12', name: 'Gastric & Acidity', bn: 'গ্যাস ও অম্বল', parent: null, rxDefault: false, active: true, submittedBy: 'Padma Pharmacy', pending: true },
];

const areaSuggestions = [
    { id: 'AS-31', name: 'Mirpur 12 (Bus stand)', type: 'area', parentId: 'up-mir', parentPath: 'Dhaka → Dhaka → Mirpur', by: 'Rahman Medicine Distribution (Supplier)', count: 4, at: at(-1, 15), status: 'pending', similar: null },
    { id: 'AS-32', name: 'Pallobi', type: 'area', parentId: 'up-mir', parentPath: 'Dhaka → Dhaka → Mirpur', by: 'New Life Pharmacy', count: 2, at: at(-2, 11), status: 'pending', similar: 'Pallabi' },
    { id: 'AS-33', name: 'Shathibari Bazar', type: 'market', parentId: 'up-mit', parentPath: 'Rangpur → Rangpur → Mithapukur', by: 'Mizanur Rahman (Partner)', count: 3, at: at(-3, 18), status: 'pending', similar: null },
    { id: 'AS-34', name: 'Kazi Para', type: 'area', parentId: 'up-mir', parentPath: 'Dhaka → Dhaka → Mirpur', by: 'Maa Pharmacy', count: 1, at: at(-4, 10), status: 'pending', similar: 'Kazipara' },
    { id: 'AS-35', name: 'Jigatola Bazar', type: 'market', parentId: 'up-dhn', parentPath: 'Dhaka → Dhaka → Dhanmondi', by: 'Patient app (address)', count: 6, at: at(-5, 9), status: 'pending', similar: null },
];

const rule = (text, action, level = 'yellow') => ({ text, action, level });
const triageProtocols = [
    {
        id: 'TP-FEV', name: 'Fever (adult)', area: 'General', owner: 'Dr. Shahana Parvin',
        versions: [
            { v: 'v3', status: 'published', by: 'Dr. Shahana Parvin', reviewer: 'Prof. Dr. Mahbubur Rahman', at: at(-40, 12), publishedAt: at(-38, 12), note: 'Dengue season update',
              rules: [rule('জ্বর ১০৩°F বা বেশি ৩ দিন+', 'আজই ডাক্তার'), rule('জ্বর + শরীরে লাল দাগ / রক্তপাত', 'Emergency — dengue warning', 'red'), rule('জ্বর + শ্বাসকষ্ট', 'Emergency', 'red')] },
            { v: 'v4', status: 'review', by: 'Dr. Shahana Parvin', reviewer: null, at: at(-2, 16), note: 'Typhoid ৫+ দিন যোগ, প্যারাসিটামল সর্বোচ্চ ডোজ সতর্কতা',
              rules: [rule('জ্বর ১০৩°F বা বেশি ৩ দিন+', 'আজই ডাক্তার'), rule('জ্বর + শরীরে লাল দাগ / রক্তপাত', 'Emergency — dengue warning', 'red'), rule('জ্বর + শ্বাসকষ্ট', 'Emergency', 'red'), rule('জ্বর ৫ দিনের বেশি', 'ডাক্তার + Widal/Blood culture বিবেচনা')] },
        ],
    },
    {
        id: 'TP-CHD', name: 'Child fever & vomiting', area: 'Paediatrics', owner: 'Dr. Nusrat Jahan',
        versions: [
            { v: 'v2', status: 'published', by: 'Dr. Nusrat Jahan', reviewer: 'Dr. Shahana Parvin', at: at(-60, 12), publishedAt: at(-58, 12), note: '',
              rules: [rule('৩ মাসের কম শিশুর জ্বর', 'Emergency', 'red'), rule('বারবার বমি, কিছুই রাখতে পারছে না', 'আজই ডাক্তার'), rule('প্রস্রাব ৮ ঘণ্টা বন্ধ / খুব দুর্বল', 'Emergency — dehydration', 'red')] },
        ],
    },
    {
        id: 'TP-CP', name: 'Chest pain', area: 'Cardiology', owner: 'Dr. Mahmudul Hasan',
        versions: [
            { v: 'v1', status: 'draft', by: 'Dr. Mahmudul Hasan', reviewer: null, at: at(-1, 21), note: 'প্রথম খসড়া',
              rules: [rule('বুকে চাপ ধরা ব্যথা > ১৫ মিনিট', 'Emergency — 999 / নিকটস্থ হাসপাতাল', 'red'), rule('ব্যথা বাম হাত/চোয়ালে ছড়ায়, ঘাম', 'Emergency', 'red')] },
        ],
    },
];

const smsUsage = [
    { id: 'ph1', org: 'Shifa Pharmacy', balance: 412, purchased: 1500, used: 1088, failed: 9, gateway: 'gw1', masking: true, sender: 'SHIFAPHARM', lowAt: 200, byKind: { due: 420, refill: 260, receipt: 310, otp: 58, owner_summary: 40 } },
    { id: 'ph2', org: 'Lakeside Pharma', balance: 8350, purchased: 20000, used: 11650, failed: 64, gateway: 'gw1', masking: true, sender: 'LAZZPHARMA', lowAt: 1000, byKind: { due: 2100, refill: 3900, receipt: 4800, otp: 610, owner_summary: 240 } },
    { id: 'ph3', org: 'Popular Medicine Corner', balance: 36, purchased: 500, used: 464, failed: 3, gateway: 'gw2', masking: false, sender: '—', lowAt: 100, byKind: { due: 380, refill: 0, receipt: 60, otp: 24, owner_summary: 0 } },
    { id: 'ph4', org: 'Rahman Pharmacy', balance: 0, purchased: 300, used: 300, failed: 2, gateway: 'gw2', masking: false, sender: '—', lowAt: 50, byKind: { due: 260, refill: 0, receipt: 0, otp: 40, owner_summary: 0 } },
    { id: 'ph5', org: 'Tamanna Pharmacy', balance: 2140, purchased: 5000, used: 2860, failed: 18, gateway: 'gw1', masking: true, sender: 'TAMANNA', lowAt: 500, byKind: { due: 900, refill: 820, receipt: 960, otp: 120, owner_summary: 60 } },
    { id: 'ph8', org: 'Khulna Medical Store', balance: 640, purchased: 3000, used: 2360, failed: 41, gateway: 'gw2', masking: false, sender: '—', lowAt: 300, byKind: { due: 1300, refill: 400, receipt: 520, otp: 140, owner_summary: 0 } },
];

/* ---------- Agent O additions: supplier returns, demand split, deals, MRP feed ---------- */

const supReturns = [
    { id: 'SRT-5', pharmacy: 'Popular Medicine Corner', outletId: 'o2', kind: 'expiry', medicineId: 1, batch: 'NP2301', qty: '3 Box', value: 306, at: at(-2, 13), note: 'মেয়াদ শেষ — সিল খোলা হয়নি' },
    { id: 'SRT-4', pharmacy: 'Maa Pharmacy', outletId: 'o4', kind: 'return', medicineId: 3, batch: 'SC2405', qty: '1 Box', value: 490, at: at(-3, 17), note: 'ভুল ওষুধ এসেছিল (Sergel চেয়েছিল)' },
];

// 30-day demand history by brand preference (exact brand vs equivalent generic OK).
const supDemandSplit = [
    { medicineId: 1, exact: 18, generic: 9, wonExact: 12, wonGeneric: 2 },
    { medicineId: 3, exact: 11, generic: 14, wonExact: 6, wonGeneric: 3 },
    { medicineId: 8, exact: 9, generic: 3, wonExact: 4, wonGeneric: 0 },
    { medicineId: 7, exact: 4, generic: 6, wonExact: 1, wonGeneric: 1 },
    { medicineId: 9, exact: 3, generic: 12, wonExact: 2, wonGeneric: 5 },
    { medicineId: 6, exact: 7, generic: 2, wonExact: 5, wonGeneric: 0 },
];

const supDeals = [
    { id: 'DL-3', title: 'Napa 500 — ১০ বক্সে ১ বক্স ফ্রি', medicineId: 1, kind: 'scheme', buyQty: 10, freeQty: 1, discountPct: 0, unit: 'Box', validTill: d(20), audience: 'connected', outletIds: ['o1', 'o2'], status: 'live', sentAt: at(-3, 10), views: 9, orders: 2 },
    { id: 'DL-2', title: 'Seclo 20 — ৫% ছাড় (এই সপ্তাহ)', medicineId: 3, kind: 'discount', buyQty: 0, freeQty: 0, discountPct: 5, unit: 'Box', validTill: d(-1), audience: 'connected', outletIds: ['o1', 'o2'], status: 'ended', sentAt: at(-9, 10), views: 14, orders: 5 },
];

const supMrpFeed = [
    { id: 'MF-2', medicineId: 6, oldMrp: 8, newMrp: 9, effective: d(-10), note: 'Square price list — Oct', notified: 2, at: at(-10, 11), status: 'published' },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const patchOf = (x, patch) => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) });
const upd = (arr = [], id, patch) => arr.map((x) => (x.id === id ? patchOf(x, patch) : x));

const PLAN_STARTER = 500; // fees.js prices.pharmacy_starter

/**
 * A partner-brought shop pays a plan invoice → the partner's earning, auto-approved (the invoice is the proof). Pure.
 * Rules: lib/partnerEarnings.js (owner 2026-11-17).
 *   - FIRST payment  → 30% "নতুন দোকান", lead → "টাকা দিয়েছে", shop active 30 days; then this month's target slab
 *                      is checked and the missing part of the bonus is added ("লক্ষ্য বোনাস").
 *   - LATER payments → 10% "মাসিক ভাগ" while inside the shop's first 12 months; once per invoice (never doubled).
 * Base = the plan part of the invoice (`planAmount` when it also has add-ons; else `amount`).
 */
function partnerOnPayment(s, ph, inv) {
    if (!ph?.partner) return s;
    const r = rulesOf(s);
    const rows = s.ptn_commissions || [];
    if (rows.some((c) => c.invoiceId === inv.id)) return s;
    const lead = (s.ptn_leads || []).find((l) => l.kind === 'pharmacy' && phoneKey(l.phone) === phoneKey(ph.phone));
    const mine = (c) => c.phId === ph.id || (lead && c.leadId === lead.id);
    const firstRow = rows.find((c) => kindOf(c) === 'first' && mine(c));
    const base = inv.planAmount ?? inv.amount;
    const plan = String(inv.item || 'Starter').split(' ')[0];
    const t = new Date().toISOString();
    const row = (kind, amount, extra = {}) => ({ id: `PC-${kind[0].toUpperCase()}${String(inv.id).slice(-4)}`, kind, leadId: lead?.id, phId: ph.id, name: ph.name, plan, amount, status: 'approved', invoiceId: inv.id, at: t, ...extra });

    if (firstRow) {
        const until = new Date(firstRow.at);
        until.setMonth(until.getMonth() + r.monthlyMonths);
        if (new Date() > until) return s; // the shop's 12 months are over
        return { ...s, ptn_commissions: [row('monthly', monthlyShare(base, r)), ...rows] };
    }

    let next = [row('first', firstCommission(base, r)), ...rows];
    // target slab for this calendar month — add only what is still missing
    const now0 = new Date();
    const inMonth = (c) => new Date(c.at).getMonth() === now0.getMonth() && new Date(c.at).getFullYear() === now0.getFullYear();
    const firstsThisMonth = next.filter((c) => kindOf(c) === 'first' && c.status !== 'reversed' && inMonth(c)).length;
    const given = next.filter((c) => kindOf(c) === 'target' && inMonth(c)).reduce((a, c) => a + c.amount, 0);
    const owed = slabBonus(firstsThisMonth, r) - given;
    if (owed > 0) next = [{ id: `PC-B${Date.now().toString(36).slice(-5)}`, kind: 'target', name: `লক্ষ্য বোনাস — এই মাসে ${firstsThisMonth}টা দোকান`, plan: '—', amount: owed, status: 'approved', at: t }, ...next];
    return {
        ...s,
        ptn_commissions: next,
        ptn_leads: lead && lead.status !== 'paid' ? upd(s.ptn_leads, lead.id, { status: 'paid', paidAt: t }) : s.ptn_leads,
        adm_pharmacies: upd(s.adm_pharmacies, ph.id, { status: 'active', renewal: daysFromNow(30) }),
    };
}
const auditRow = (s, action, target, actor = ADMIN_ACTOR) =>
    [{ id: `AU-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: now(), actor, action, target }, ...(s.adm_audit || [])].slice(0, 300);
const opt = (o) => (typeof o === 'string' ? { msg: o } : o || {});

const mapTree = (nodes, id, fn) => nodes.map((n) => (n.id === id ? fn(n) : { ...n, children: mapTree(n.children || [], id, fn) }));
function addToTree(nodes, parentId, child) {
    return nodes.map((n) => (n.id === parentId ? { ...n, children: [...(n.children || []), child] } : { ...n, children: addToTree(n.children || [], parentId, child) }));
}

export default {
    seed: () => ({
        adm_pharmacies: pharmacies,
        adm_plans: plans,
        adm_addons: addons,
        adm_invoices: invoices,
        adm_coupons: coupons,
        adm_credits: credits,
        adm_verifications: verifications,
        // owner 2026-11-19: no heavy checks at the start — a doctor's degree / main-department change saves at once
        // (shown to Admin "শুধু দেখার জন্য"); turn this on later to make such changes wait for Admin first.
        adm_verifyRules: { doctorDegreeCheck: false },
        adm_submissions: submissions,
        adm_submissionDecisions: {},
        adm_globalMedicines: globalMedicines,
        // A doctor's / supplier's own medicine not in the master (only its owner sees it until Admin decides):
        // { id: 'CM-…', brand, generic, strength, form, company, mrp, pack, owner: { kind: 'doctor'|'supplier', id, name }, globalId?, review?, at }
        adm_customMeds: [],
        adm_monographs: {}, // "ওষুধ জানুন" per generic, edited by Admin { [generic]: { group, use[], how, side[], serious[], avoid[], caution[], pregnancy, child, food, storage, reviewedBy, reviewedAt } }
        adm_generics: generics,
        adm_manufacturers: manufacturers,
        // company names typed by shops (not on the list yet) → Admin adds or merges: { id, name, shop, at, status: new|added|merged, to? }
        adm_companyNames: [],
        adm_forms: forms,
        adm_units: units,
        adm_packTemplates: packTemplates,
        adm_mrpQueue: mrpQueue,
        adm_dgdaImports: dgdaImports,
        adm_locations: withNames(locations),
        adm_zones: zones,
        adm_unclaimedSuppliers: unclaimedSuppliers,
        adm_unclaimedPharmacies: unclaimedPharmacies,
        adm_duplicates: duplicates,
        adm_claims: claims,
        adm_invitations: invitations,
        adm_referrals: referrals,
        adm_disputes: disputes,
        adm_refunds: refunds,
        adm_commissionRules: commissionRules,
        adm_settlements: settlements,
        adm_aiProviders: aiProviders,
        // auto-switch to the next provider when one runs out + what switched when (lib/ai/providers.js)
        adm_aiRouting: { autoSwitch: true, log: [{ at: d(-9), from: 'Anthropic Claude', to: 'OpenAI', reason: 'Claude ৪ মিনিট সাড়া দেয়নি — পরেরটায় চলেছে, পরে নিজে ফিরেছে', back: true }] },
        adm_prompts: prompts,
        adm_redFlags: redFlags,
        adm_aiUsage: aiUsage,
        adm_lowConfidence: lowConfidence,
        adm_tickets: tickets,
        adm_announcements: announcements,
        adm_onboarding: onboarding,
        adm_modules: modules,
        adm_adminUsers: adminUsers,
        adm_gateways: gateways,
        adm_audit: audit,
        adm_jobs: jobs,
        adm_backups: backups,
        adm_partners: partners,
        adm_revenueSeries: revenueSeries,

        sup_profile: supProfile,
        sup_relationships: supRelationships,
        sup_catalog: supCatalog,
        sup_invoices: supInvoices,
        sup_collections: supCollections,
        sup_visits: supVisits,
        sup_demandZones: supDemandZones,
        sup_claimDecisions: {},
        sup_insightsTrial: false,

        adm_categories: categories,
        adm_areaSuggestions: areaSuggestions,
        adm_triageProtocols: triageProtocols,
        adm_smsUsage: smsUsage,
        sup_returns: supReturns,
        sup_returnDecisions: {},
        // Seed: a credit note already given to a pharmacy, not yet claimed from the company (companies page demo).
        sup_creditNotes: [{ id: 'CN-S-07', ref: 'SRT-2', pharmacy: 'Popular Medicine Corner', amount: 612, kind: 'expiry', at: at(-9, 12), medicineId: 1, company: 'Beximco' }],
        sup_demandSplit: supDemandSplit,
        sup_deals: supDeals,
        sup_mrpFeed: supMrpFeed,

        ptn_profile: ptnProfile,
        ptn_leads: ptnLeads,
        ptn_commissions: ptnCommissions,
        ptn_payouts: ptnPayouts,
        ptn_team: ptnTeam,
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        const say = (msg) => msg && notify(msg);

        return {
            /* ---------- generic CRUD on any list/object key ---------- */

            /** Prepend an item to list `key`. opts: string message or { msg, audit, prefix }. Returns the id. */
            /** A shop typed a company not on Admin's list (while adding a medicine): note it once for Admin. */
            adm_noteCompanyName: (name, shop = '') => {
                const n = String(name || '').trim();
                if (!n || n === '—') return;
                const s0 = getState();
                const key = n.toLowerCase();
                if ((s0.adm_manufacturers || []).some((m) => m.short.toLowerCase() === key || m.name.toLowerCase() === key)) return;
                if ((s0.adm_companyNames || []).some((x) => x.name.toLowerCase() === key && x.status === 'new')) return;
                setState((s) => ({ ...s, adm_companyNames: [{ id: nextId('CN'), name: n, shop, at: new Date().toISOString(), status: 'new' }, ...(s.adm_companyNames || [])] }));
            },
            /** Admin: to = null → add to the main list (every shop gets it) · to = a list company (short) → merge: the shop's
             *  medicines carrying the typed name move to that company. */
            adm_resolveCompanyName: (id, to = null) => {
                const s0 = getState();
                const row = (s0.adm_companyNames || []).find((x) => x.id === id);
                if (!row) return;
                setState((s) => ({
                    ...s,
                    adm_companyNames: s.adm_companyNames.map((x) => (x.id === id ? { ...x, status: to ? 'merged' : 'added', to: to || row.name } : x)),
                    ...(to
                        ? {
                              medicines: s.medicines.map((m) => (m.company === row.name ? { ...m, company: to } : m)),
                              // the same typed name on supplier records (both sides) → the list's name, so matching keeps working
                              suppliers: (s.suppliers || []).map((x) => ((x.companies || []).includes(row.name) ? { ...x, companies: [...new Set(x.companies.map((c) => (c === row.name ? to : c)))] } : x)),
                              ...(s.sup_profile?.companies?.includes(row.name) ? { sup_profile: { ...s.sup_profile, companies: [...new Set(s.sup_profile.companies.map((c) => (c === row.name ? to : c)))] } } : {}),
                          }
                        : { adm_manufacturers: [{ id: nextId('MF'), name: row.name, short: row.name, products: 0 }, ...(s.adm_manufacturers || [])] }),
                    adm_audit: auditRow(s, to ? 'Company name merged' : 'Company added from shop', to ? `${row.name} → ${to}` : row.name),
                }));
                say(to ? `"${row.name}" এখন "${to}" — দোকানের ওষুধ আর সাপ্লায়ারের লিস্টও বদলেছে` : `"${row.name}" মূল লিস্টে যোগ হলো`);
            },
            bizAdd: (key, item, o) => {
                const { msg, audit: a, prefix = 'ID' } = opt(o);
                const id = item.id || nextId(prefix);
                setState((s) => ({ ...s, [key]: [{ ...item, id }, ...(s[key] || [])], ...(a ? { adm_audit: auditRow(s, a, item.name || item.title || id) } : {}) }));
                say(msg);
                return id;
            },

            /** Patch one item (object or fn(item) => patch) in list `key`. */
            bizUpdate: (key, id, patch, o) => {
                const { msg, audit: a, target } = opt(o);
                setState((s) => ({ ...s, [key]: upd(s[key], id, patch), ...(a ? { adm_audit: auditRow(s, a, target || id) } : {}) }));
                say(msg);
            },

            bizRemove: (key, id, o) => {
                const { msg, audit: a, target } = opt(o);
                setState((s) => ({ ...s, [key]: (s[key] || []).filter((x) => x.id !== id), ...(a ? { adm_audit: auditRow(s, a, target || id) } : {}) }));
                say(msg);
            },

            /** Replace a key (value or fn(prev) => next). */
            bizSet: (key, value, o) => {
                const { msg, audit: a, target } = opt(o);
                setState((s) => ({ ...s, [key]: typeof value === 'function' ? value(s[key]) : value, ...(a ? { adm_audit: auditRow(s, a, target || key) } : {}) }));
                say(msg);
            },

            /* ---------- Platform Admin ---------- */

            /**
             * Approve / reject a verification. `licence` = { no, expiry } (pharmacy drug licence, checked on the paper)
             * → saved on the item and on its pharmacy (adm_pharmacies.licence / licenceExpiry).
             */
            adm_setVerifyRule: (key, on) => {
                setState((s) => ({ ...s, adm_verifyRules: { ...(s.adm_verifyRules || {}), [key]: on } }));
                notify(on ? 'চালু — ডাক্তার ডিগ্রি বদলালে আগে আপনার যাচাই, তারপর দেখাবে' : 'বন্ধ — ডাক্তার ডিগ্রি বদলালে সাথে সাথে সেভ; আপনার কাছে শুধু দেখার জন্য আসবে', 'success');
            },
            adm_decideVerification: (id, decision, reason = '', licence = null) => {
                setState((s) => {
                    const v = s.adm_verifications.find((x) => x.id === id);
                    const lic = decision === 'approved' && licence?.no ? { licenceNo: licence.no.trim().toUpperCase(), licenceExpiry: licence.expiry || null } : {};
                    return {
                        ...s,
                        adm_verifications: upd(s.adm_verifications, id, { status: decision, reason, decidedAt: now(), ...lic }),
                        // a doctor's re-check: approved → the "যাচাই করা" mark comes back
                        // doctor rows: approved → the mark (back); an info-only change found wrong → the mark comes off
                        ...(v?.kind === 'doctor' && v.orgId && (decision === 'approved' || v.info) ? { doctors: (s.doctors || []).map((d) => (d.id === v.orgId ? { ...d, verified: decision === 'approved' } : d)) } : {}),
                        ...(lic.licenceNo && v?.orgId ? { adm_pharmacies: upd(s.adm_pharmacies, v.orgId, { licence: lic.licenceNo, licenceExpiry: lic.licenceExpiry }) } : {}),
                        adm_audit: auditRow(s, decision === 'approved' ? `Verification approved${lic.licenceNo ? ` — ${lic.licenceNo}, মেয়াদ ${lic.licenceExpiry || '—'}` : ''}` : `Verification rejected: ${reason}`, v?.name),
                    };
                });
                notify(decision === 'approved' ? 'Verified — ব্যবহারকারীকে SMS গেছে' : 'Reject হয়েছে — কারণসহ SMS গেছে');
            },

            /** decision: approve | merge | private | reject. Works for own and other slices' submissions (decision stored by id). */
            // The decision also reaches the shop's own medicine (sub.medicineId, else the pending row with that name):
            //   approve → new master row from the shop's details, shop row linked · merge → linked to the chosen master row
            //   private → stays the shop's own (only that pharmacy sees it) · reject → stays the shop's own, with the reason.
            // approve options: patch = master fields Admin corrected while reviewing, info = "ওষুধ জানুন" for the generic.
            // Returns the new master id (approve) so the details can open right after.
            adm_decideSubmission: (sub, decision, { mergeWith, mergeId, note, patch, info } = {}) => {
                const newId = decision === 'approve' && sub.type !== 'unit' ? nextId('G') : null; // outside the updater (StrictMode runs it twice)
                setState((s) => {
                    const next = { ...s, adm_submissionDecisions: { ...s.adm_submissionDecisions, [sub.id]: { decision, mergeWith, note, at: now() } } };
                    const shopMed = sub.type === 'unit' || sub.customId ? null : (s.medicines || []).find((m) => (sub.medicineId != null && m.id === sub.medicineId) || (m.submitted && m.brand === sub.name));
                    const customMed = sub.customId ? (s.adm_customMeds || []).find((c) => c.id === sub.customId) : null; // a doctor's / supplier's own
                    let linkTo = decision === 'merge' ? mergeId : null;
                    if (decision === 'approve' && sub.type === 'unit') {
                        next.adm_units = [...s.adm_units, { id: nextId('U'), name: sub.name, kind: 'pack', scope: 'global' }];
                    } else if (decision === 'approve') {
                        const src = shopMed || customMed || {};
                        linkTo = newId;
                        next.adm_globalMedicines = [{ id: linkTo, brand: sub.name, nameBn: src.nameBn, aliases: src.aliases || [], generic: src.generic || sub.generic || '—', genericBn: src.genericBn, strength: src.strength || sub.strength || '', form: src.form || sub.form || 'Tablet', company: src.company || sub.company || '—', category: src.category, mrp: src.mrp || sub.mrp || 0, pack: src.pack, rx: !!src.rx, imageUrl: src.photo || src.imageUrl, dgda: false, status: 'approved', ...(patch || {}) }, ...s.adm_globalMedicines];
                        // the facts the shop wrote (or Admin's reviewed version) become the generic's "ওষুধ জানুন" — never over an existing reviewed one unless Admin sent it
                        const generic = (patch && patch.generic) || src.generic || sub.generic;
                        const facts = info || src.info;
                        if (generic && facts && Object.keys(facts).length && (info || !s.adm_monographs?.[generic])) next.adm_monographs = { ...(s.adm_monographs || {}), [generic]: { ...(s.adm_monographs?.[generic] || {}), ...facts, reviewedBy: s.session?.userName || 'Admin', reviewedAt: now() } };
                    }
                    if (shopMed) {
                        const review = { status: { approve: 'approved', merge: 'merged', private: 'private', reject: 'rejected' }[decision], at: now(), note, mergeWith };
                        next.medicines = s.medicines.map((m) => (m.id === shopMed.id ? { ...m, submitted: undefined, review, ...(linkTo != null ? { globalId: linkTo, local: undefined } : {}) } : m));
                    }
                    if (customMed) {
                        const review = { status: { approve: 'approved', merge: 'merged', private: 'private', reject: 'rejected' }[decision], at: now(), note, mergeWith };
                        next.adm_customMeds = s.adm_customMeds.map((c) => (c.id === customMed.id ? { ...c, review, ...(linkTo != null ? { globalId: linkTo } : {}) } : c));
                    }
                    next.adm_audit = auditRow(s, `Submission: ${decision}${mergeWith ? ` → ${mergeWith}` : ''}`, sub.name);
                    return next;
                });
                const msgs = {
                    approve: 'Global Master-এ যোগ হয়েছে — সব ফার্মেসি পাবে',
                    merge: 'বিদ্যমান ওষুধের সাথে merge — ফার্মেসির রেকর্ড link হয়েছে',
                    private: 'শুধু ওই ফার্মেসির জন্য private থাকবে',
                    reject: 'Reject — ফার্মেসিকে কারণ জানানো হয়েছে',
                };
                notify(msgs[decision]);
                return newId;
            },

/**
             * Doctor (Rx) or supplier (catalog) did not find a medicine → their own row, usable by them at once, and one
             * submission in Admin → Medicine Master → "জমা" (same review as a pharmacy's). Returns the new id ('CM-…').
             */
            master_addCustom: ({ owner, med }) => {
                const id = nextId('CM');
                const subId = nextId('MS');
                const kindBn = { doctor: 'ডাক্তার', supplier: 'সাপ্লায়ার' }[owner.kind] || owner.kind;
                const row = { id, brand: med.brand.trim(), generic: (med.generic || '').trim(), strength: (med.strength || '').trim(), form: med.form || 'Tablet', company: (med.company || '').trim(), mrp: Number(med.mrp) || 0, pack: packFor(med.form), owner, custom: true, at: now() };
                setState((s) => ({
                    ...s,
                    adm_customMeds: [row, ...(s.adm_customMeds || [])],
                    adm_submissions: [{ id: subId, type: 'medicine', name: row.brand, detail: [row.generic, row.strength, row.form, row.company].filter(Boolean).join(' · ') + ` (${kindBn} নিজে লিখেছেন)`, from: `${owner.name} (${kindBn})`, at: now(), customId: id, generic: row.generic, strength: row.strength, form: row.form, company: row.company, mrp: row.mrp }, ...(s.adm_submissions || [])],
                }));
                notify(`${row.brand} যোগ হয়েছে — এখনই ব্যবহার করতে পারবেন; Admin দেখে সবার লিস্টে তুলবেন`);
                return id;
            },

            /** Admin saves "ওষুধ জানুন" for a generic — every brand of it, every portal (lib/medInfo.js). */
            adm_saveMonograph: (generic, info) => {
                setState((s) => ({ ...s, adm_monographs: { ...(s.adm_monographs || {}), [generic]: { ...info, reviewedBy: s.session?.userName || 'Admin', reviewedAt: now() } }, adm_audit: auditRow(s, 'Medicine facts edited', generic) }));
                notify(`${generic}-এর তথ্য সেভ হয়েছে — এই জেনেরিকের সব ব্র্যান্ডে, সব পোর্টালে দেখাবে`);
            },

            adm_requestSupportAccess: (phId, { hours, reason }) => {
                setState((s) => {
                    const ph = s.adm_pharmacies.find((p) => p.id === phId);
                    return {
                        ...s,
                        adm_pharmacies: upd(s.adm_pharmacies, phId, { supportAccess: { status: 'requested', hours, reason, at: now() } }),
                        adm_audit: auditRow(s, `Support Access চাওয়া হয়েছে (${hours} ঘণ্টা) — ${reason}`, ph?.name),
                    };
                });
                notify('অনুরোধ গেছে — মালিক অ্যাপে Allow করলে read-only access চালু হবে');
            },

            adm_setSupportAccess: (phId, status) => {
                setState((s) => {
                    const ph = s.adm_pharmacies.find((p) => p.id === phId);
                    const sa = ph?.supportAccess || {};
                    const until = status === 'granted' ? new Date(Date.now() + (sa.hours || 1) * 3600e3).toISOString() : sa.until;
                    return {
                        ...s,
                        adm_pharmacies: upd(s.adm_pharmacies, phId, { supportAccess: { ...sa, status, until } }),
                        adm_audit: auditRow(s, `Support Access ${status}`, ph?.name),
                    };
                });
                notify(status === 'granted' ? 'ফার্মেসি অনুমতি দিয়েছে — সময়সীমা চালু (ডেমো)' : 'Support Access বন্ধ');
            },

            /** extra: { names: [{ locale, name } | { kind: 'alias', name }], code, lat, lng, market } */
            adm_addLocation: (parentId, name, type, extra = {}) => {
                const child = { id: nextId('LOC'), name, type, names: extra.names || [], ...(extra.code ? { code: extra.code } : {}), ...(extra.lat != null ? { lat: extra.lat, lng: extra.lng } : {}), ...(extra.market ? { market: true } : {}), children: [] };
                setState((s) => ({ ...s, adm_locations: parentId ? addToTree(s.adm_locations, parentId, child) : [...s.adm_locations, child], adm_audit: auditRow(s, `Location যোগ (${type})`, name) }));
                notify(`${name} যোগ হয়েছে`);
            },

            /**
             * Edit one place: patch { name?, names?, code?, lat?, lng? }. A changed main name keeps the old one as an
             * alias (old data and old spellings still find it). Only changed fields go to the audit.
             */
            adm_updateLocation: (id, patch) => {
                const s0 = getState();
                const cur = flatLocations(s0.adm_locations).find((r) => r.id === id)?.node;
                if (!cur) return;
                const next = { ...cur, ...patch };
                if (patch.name && patch.name !== cur.name && !(next.names || []).some((x) => x.name === cur.name)) next.names = [...(next.names || []), { kind: 'alias', name: cur.name }];
                const changed = Object.keys(patch).filter((k) => JSON.stringify(cur[k] ?? null) !== JSON.stringify(next[k] ?? null));
                if (!changed.length) return;
                setState((s) => ({ ...s, adm_locations: mapTree(s.adm_locations, id, (n) => ({ ...next, children: n.children })), adm_audit: auditRow(s, 'Location edited', `${cur.name}: ${changed.join(', ')}`) }));
                notify('এলাকা সেভ হয়েছে');
            },

            /**
             * Many places at once (Admin → ফাইল থেকে বসান). rows: [{ parentId, type, name, names, code }] already checked by
             * the page (parent found, not a duplicate). Parents must come before children — rows that point to a row of
             * the same file use parentRef (its index); the id is made here. Returns { added }.
             */
            adm_importLocations: (rows, file = '') => {
                const ids = rows.map(() => nextId('LOC'));
                setState((s) => {
                    let tree = s.adm_locations;
                    rows.forEach((r, i) => {
                        const child = { id: ids[i], name: r.name, type: r.type, names: r.names || [], ...(r.code ? { code: r.code } : {}), children: [] };
                        const parentId = r.parentRef != null ? ids[r.parentRef] : r.parentId;
                        tree = parentId ? addToTree(tree, parentId, child) : [...tree, child];
                    });
                    return { ...s, adm_locations: tree, adm_locImports: [{ id: nextId('LI'), at: now(), file, added: rows.length }, ...(s.adm_locImports || [])], adm_audit: auditRow(s, 'Locations imported', `${rows.length} ${file}`) };
                });
                notify(`${rows.length}টা জায়গা লিস্টে বসেছে`);
                return { added: rows.length };
            },

            adm_resolveDuplicate: (id, decision) => {
                setState((s) => ({ ...s, adm_duplicates: upd(s.adm_duplicates, id, { status: decision }), adm_audit: auditRow(s, decision === 'linked' ? 'Duplicate linked to central identity' : 'Marked not same', id) }));
                notify(decision === 'linked' ? 'Central identity-তে link — পুরোনো হিসাব যেমন ছিল তেমনই থাকবে' : 'আলাদা হিসেবে রাখা হলো');
            },

            adm_decideClaim: (id, decision) => {
                setState((s) => {
                    const c = s.adm_claims.find((x) => x.id === id);
                    return { ...s, adm_claims: upd(s.adm_claims, id, { status: decision }), adm_audit: auditRow(s, `Claim ${decision}`, c?.name) };
                });
                notify(decision === 'approved' ? 'Claim approved — local রেকর্ডগুলো link হয়েছে' : 'Claim rejected');
            },

            adm_grantReferral: (id) => {
                setState((s) => {
                    const r = s.adm_referrals.find((x) => x.id === id);
                    return {
                        ...s,
                        adm_referrals: upd(s.adm_referrals, id, { granted: true }),
                        adm_credits: [{ id: nextId('CR'), org: r.referrer, amount: 200, reason: `Referral qualified — ${r.referred}`, at: now() }, ...s.adm_credits],
                        adm_audit: auditRow(s, 'Referral reward (SaaS credit)', r.referrer),
                    };
                });
                notify('৳২০০ SaaS credit যোগ হয়েছে + সাপ্লায়ারের trial চালু');
            },

            /* ---------- Admin: categories ---------- */

            /** Merge category `fromId` into `toId`: global medicines move over, the old one is kept as an alias (not deleted). */
            adm_mergeCategory: (fromId, toId) => {
                setState((s) => {
                    const from = s.adm_categories.find((c) => c.id === fromId);
                    const to = s.adm_categories.find((c) => c.id === toId);
                    return {
                        ...s,
                        adm_categories: upd(s.adm_categories, fromId, { active: false, pending: false, mergedInto: toId }),
                        adm_globalMedicines: s.adm_globalMedicines.map((m) => (m.category === from?.name ? { ...m, category: to?.name } : m)),
                        adm_audit: auditRow(s, `Category merged → ${to?.name}`, from?.name),
                    };
                });
                notify('Merge হয়েছে — পুরোনো নাম alias হিসেবে থাকবে, ফার্মেসির ওষুধ নতুন category-তে');
            },

            /* ---------- Admin: area / market suggestions ---------- */

            /** Approve: the suggested area/market is added under its upazila in the Location Master. */
            /**
             * Someone typed a village / bazar not on the list (ui/LocationPick): it works for them at once (review:
             * 'pending', under the place they chose) and goes to Admin's queue. Returns the new node id.
             */
            adm_suggestArea: ({ name, parentId, by = '', market = false }) => {
                const s0 = getState();
                const parent = flatLocations(s0.adm_locations).find((r) => r.id === parentId);
                if (!parent || !name.trim()) return null;
                const nodeId = nextId('LOC');
                const child = { id: nodeId, name: name.trim(), type: 'area', market, review: 'pending', names: [], children: [] };
                setState((s) => ({
                    ...s,
                    adm_locations: addToTree(s.adm_locations, parentId, child),
                    adm_areaSuggestions: [{ id: nextId('AS'), name: name.trim(), type: market ? 'market' : 'area', parentId, nodeId, parentPath: parent.trail.map((n) => n.name).join(' → '), by, count: 1, at: now(), status: 'pending', similar: null }, ...(s.adm_areaSuggestions || [])],
                }));
                notify(`"${name.trim()}" যোগ হলো — এখনই বাছা যাবে, Admin দেখে নেবেন`);
                return nodeId;
            },

            adm_approveArea: (id, name) => {
                setState((s) => {
                    const a = s.adm_areaSuggestions.find((x) => x.id === id);
                    if (!a) return s;
                    const finalName = (name || a.name).trim();
                    // already in the tree (typed by someone, pending) → just mark it approved (and the name Admin fixed)
                    if (a.nodeId)
                        return {
                            ...s,
                            adm_locations: mapTree(s.adm_locations, a.nodeId, (n) => ({ ...n, name: finalName, review: 'approved', names: finalName !== n.name ? [...(n.names || []), { kind: 'alias', name: n.name }] : n.names })),
                            adm_areaSuggestions: upd(s.adm_areaSuggestions, id, { status: 'approved', finalName, decidedAt: now() }),
                            adm_audit: auditRow(s, `New ${a.type === 'market' ? 'market' : 'area'} approved (${a.parentPath})`, finalName),
                        };
                    const child = { id: nextId('LOC'), name: finalName, type: 'area', market: a.type === 'market', names: [], children: [] };
                    return {
                        ...s,
                        adm_locations: addToTree(s.adm_locations, a.parentId, child),
                        adm_areaSuggestions: upd(s.adm_areaSuggestions, id, { status: 'approved', finalName, decidedAt: now() }),
                        adm_audit: auditRow(s, `New ${a.type === 'market' ? 'market' : 'area'} approved (${a.parentPath})`, finalName),
                    };
                });
                notify('Location Master-এ যোগ হয়েছে — সবাই এখন লিস্ট থেকে বাছতে পারবে');
            },

            /** Merge: the typed name becomes an alias of an existing area; records pointing to it are re-linked. */
            adm_mergeArea: (id, target) => {
                setState((s) => {
                    const a = s.adm_areaSuggestions.find((x) => x.id === id);
                    const to = locationByName(s.adm_locations, target);
                    let tree = s.adm_locations;
                    // the typed spelling becomes an alias of the real place (search finds it); the pending node is retired
                    if (to && a) tree = mapTree(tree, to.id, (n) => ({ ...n, names: [...(n.names || []), { kind: 'alias', name: a.name }] }));
                    if (a?.nodeId) tree = mapTree(tree, a.nodeId, (n) => ({ ...n, review: 'merged', mergedInto: to?.id || null }));
                    return { ...s, adm_locations: tree, adm_areaSuggestions: upd(s.adm_areaSuggestions, id, { status: 'merged', mergeWith: target, decidedAt: now() }), adm_audit: auditRow(s, `Area merged → ${target}`, a?.name) };
                });
                notify(`"${target}"-এর সাথে merge — বানানভেদ alias হিসেবে খোঁজে মিলবে`);
            },

            /* ---------- Admin: triage protocol versions ---------- */

            /** New draft copied from the latest version. */
            adm_protoDraft: (protoId) => {
                setState((s) => ({
                    ...s,
                    adm_triageProtocols: upd(s.adm_triageProtocols, protoId, (p) => {
                        if (p.versions.some((v) => ['draft', 'review'].includes(v.status))) return {};
                        const last = p.versions[p.versions.length - 1];
                        const v = `v${parseInt(last.v.slice(1), 10) + 1}`;
                        return { versions: [...p.versions, { v, status: 'draft', by: ADMIN_ACTOR, reviewer: null, at: now(), note: '', rules: last.rules.map((r) => ({ ...r })) }] };
                    }),
                }));
                notify('নতুন Draft তৈরি — published version বদলায়নি');
            },
            adm_protoEdit: (protoId, v, patch) =>
                setState((s) => ({ ...s, adm_triageProtocols: upd(s.adm_triageProtocols, protoId, (p) => ({ versions: p.versions.map((x) => (x.v === v ? { ...x, ...patch } : x)) })) })),
            /** Draft → Clinical review → Published (old published → retired); reject sends back to draft. */
            adm_protoStep: (protoId, v, step, { reviewer, comment } = {}) => {
                setState((s) => {
                    const p = s.adm_triageProtocols.find((x) => x.id === protoId);
                    const versions = p.versions.map((x) => {
                        if (x.v === v) {
                            if (step === 'submit') return { ...x, status: 'review', submittedAt: now() };
                            if (step === 'approve') return { ...x, status: 'published', reviewer, publishedAt: now() };
                            if (step === 'reject') return { ...x, status: 'draft', reviewComment: comment };
                        }
                        if (step === 'approve' && x.status === 'published') return { ...x, status: 'retired' };
                        return x;
                    });
                    return { ...s, adm_triageProtocols: upd(s.adm_triageProtocols, protoId, { versions }), adm_audit: auditRow(s, `Triage protocol ${v}: ${step}`, p.name) };
                });
                notify(step === 'submit' ? 'Clinical review-এ পাঠানো — একজন clinician অনুমোদন করবেন' : step === 'approve' ? 'Published — নতুন AI triage এই version ব্যবহার করবে' : 'ফেরত পাঠানো হয়েছে — Draft-এ সংশোধন করুন');
            },
            /** Roll back: re-publish a retired version. */
            adm_protoRollback: (protoId, v) => {
                setState((s) => {
                    const p = s.adm_triageProtocols.find((x) => x.id === protoId);
                    return {
                        ...s,
                        adm_triageProtocols: upd(s.adm_triageProtocols, protoId, { versions: p.versions.map((x) => (x.v === v ? { ...x, status: 'published', publishedAt: now() } : x.status === 'published' ? { ...x, status: 'retired' } : x)) }),
                        adm_audit: auditRow(s, `Triage protocol rollback → ${v}`, p.name),
                    };
                });
                notify(`${v}-এ rollback — সাথে সাথে চালু`);
            },

            /* ---------- Admin: SMS credit ---------- */

            adm_topupSms: (orgId, qty, rate = 0.35) => {
                setState((s) => {
                    const row = s.adm_smsUsage.find((x) => x.id === orgId);
                    const amount = Math.round(qty * rate);
                    return {
                        ...s,
                        adm_smsUsage: upd(s.adm_smsUsage, orgId, (x) => ({ balance: x.balance + qty, purchased: x.purchased + qty })),
                        // our demo shop: the live wallet (bought SMS never expire) — lib/smsWallet.js
                        ...(orgId === 'ph1' ? { sms_wallets: { ...(s.sms_wallets || {}), 'ph:shifa': { ...(s.sms_wallets?.['ph:shifa'] || {}), bought: (s.sms_wallets?.['ph:shifa']?.bought || 0) + qty } } } : {}),
                        adm_invoices: [{ id: nextId('SINV'), orgId, org: row?.org, item: `SMS credit ${qty.toLocaleString()}`, amount, status: 'paid', method: 'bKash', date: now().slice(0, 10) }, ...s.adm_invoices],
                        adm_audit: auditRow(s, `SMS credit +${qty}`, row?.org),
                    };
                });
                notify(`${qty.toLocaleString()} SMS credit যোগ — ইনভয়েস তৈরি হয়েছে`);
            },

            /* ---------- Supplier: returns, deals, MRP feed ---------- */

            /** Accept / reject a pharmacy return or expiry claim. Accept → credit note + outstanding reduced. */
            sup_decideReturn: (row, status, credit) => {
                // decided once only — a second tap (slow phone) used to write a second credit note and cut the due twice
                if (getState().sup_returnDecisions?.[row.id]) return;
                const amt = status === 'accepted' ? Number(credit ?? row.value) || 0 : 0;
                setState((s) => {
                    if (s.sup_returnDecisions?.[row.id]) return s;
                    const outlet = s.supplierOutletBook.find((o) => o.id === row.outletId || o.name === row.pharmacy);
                    return {
                        ...s,
                        sup_returnDecisions: { ...s.sup_returnDecisions, [row.id]: { status, credit: amt, at: now() } },
                        sup_creditNotes: amt ? [{ id: nextId('CN-S'), ref: row.id, pharmacy: row.pharmacy, amount: amt, kind: row.kind, at: now(), medicineId: row.medicineId, company: medicines.find((m) => m.id === row.medicineId)?.company || null }, ...s.sup_creditNotes] : s.sup_creditNotes,
                        supplierOutletBook: amt && outlet ? upd(s.supplierOutletBook, outlet.id, (o) => ({ outstanding: Math.max(0, o.outstanding - amt) })) : s.supplierOutletBook,
                        // a shop on the app shares this book: its side moves too — what it owes this supplier drops by the credit,
                        // and its own return / claim row says the answer (walkthrough 2026-11-25: only the supplier's book moved,
                        // the two statements stopped matching)
                        ...(outlet?.id === OUR_OUTLET
                            ? {
                                  suppliers: amt ? (s.suppliers || []).map((sp) => (sp.id === SUPPLIER_ME ? { ...sp, due: Math.max(0, Math.round((sp.due - amt) * 100) / 100) } : sp)) : s.suppliers,
                                  stk_purchaseReturns: (s.stk_purchaseReturns || []).map((r) => (r.id === row.id ? { ...r, status, credit: amt, answeredAt: now() } : r)),
                                  stk_claims: (s.stk_claims || []).map((r) => (r.id === row.id ? { ...r, status, credit: amt, answeredAt: now() } : r)),
                              }
                            : {}),
                    };
                });
                notify(status === 'accepted' ? `ক্রেডিট নোট ৳${amt} — ফার্মেসির বাকি থেকে কমেছে, দুই পক্ষের statement-এ যাবে` : 'Return বাতিল — কারণ ফার্মেসিকে জানানো হয়েছে', status === 'accepted' ? 'success' : 'error');
            },

            sup_pushDeal: (deal) => {
                const id = nextId('DL');
                setState((s) => ({ ...s, sup_deals: [{ id, status: 'live', sentAt: now(), views: 0, orders: 0, ...deal }, ...s.sup_deals] }));
                notify(`Hot deal ${deal.outletIds.length}টি ফার্মেসিতে পাঠানো হয়েছে (App notification + SMS)`);
                return id;
            },

            /** Publish an MRP change: connected pharmacies are notified; Admin gets it in the MRP queue to verify for the global master. */
            sup_publishMrp: ({ medicineId, newMrp, effective, note }) => {
                setState((s) => {
                    const m = s.medicines.find((x) => x.id === medicineId);
                    const notified = s.supplierOutletBook.filter((o) => o.status === 'connected').length;
                    return {
                        ...s,
                        sup_mrpFeed: [{ id: nextId('MF'), medicineId, oldMrp: m?.mrp, newMrp, effective, note, notified, at: now(), status: 'published' }, ...s.sup_mrpFeed],
                        adm_mrpQueue: [{ id: nextId('MRP'), medicineId, name: m?.brand, oldMrp: m?.mrp, newMrp, source: `${s.sup_profile.name} (distributor) — ${note || 'price list'}`, status: 'pending' }, ...s.adm_mrpQueue],
                    };
                });
                notify('MRP আপডেট পাঠানো — connected ফার্মেসিরা নোটিফিকেশন পেয়েছে, Admin যাচাই করে global master-এ দেবে');
            },

            /* ---------- Supplier portal ---------- */

            /** OTP-verified claim: link the selected local records to the central supplier identity. */
            sup_claim: (linkIds) => {
                setState((s) => ({
                    ...s,
                    sup_profile: { ...s.sup_profile, claimed: true, claimedAt: now() },
                    sup_relationships: s.sup_relationships.map((r) => (linkIds.includes(r.id) ? { ...r, linked: true } : r)),
                    adm_claims: upd(s.adm_claims, 'CL-21', { status: 'approved' }),
                    adm_audit: auditRow(s, `Supplier claimed via OTP — ${linkIds.length} relationship linked`, s.sup_profile.name, 'System'),
                }));
                notify(`${linkIds.length}টা ফার্মেসি সম্পর্ক link হয়েছে — পুরোনো হিসাব অক্ষত`);
            },

            sup_invitePharmacy: (outletId, channel = 'SMS') => {
                setState((s) => {
                    const o = s.supplierOutletBook.find((x) => x.id === outletId);
                    return {
                        ...s,
                        supplierOutletBook: upd(s.supplierOutletBook, outletId, { status: 'invited', invitedAt: now() }),
                        adm_invitations: [{ id: nextId('IV'), from: s.sup_profile.name, to: o?.name, toKind: 'pharmacy', channel, at: now(), status: 'sent' }, ...s.adm_invitations],
                    };
                });
                notify(`Invite ${channel}-এ পাঠানো হয়েছে`);
            },

            /**
             * Supplier writes a collection. A shop on the app with a shared book (our demo pharmacy, o1) must confirm
             * first — nothing moves on either side until then. Shops not on the app: only this book changes.
             * method: Cash | bKash | Nagad | Rocket | Cheque (shared form: portals/supplier/CollectForm.jsx).
             * extra: { trx } (mobile money TrxID / last 4, optional) · { cheque: { no, bank, date } } → a cheque is NOT
             * money yet: status 'pending', due unchanged until "জমা হয়েছে" (sup_chequeResult, supplierTrade.js).
             */
            sup_recordCollection: (outletId, amount, method, by = 'Office', extra = {}) => {
                const id = nextId('COL');
                const shared = outletId === OUR_OUTLET;
                const cheque = method === 'Cheque' && extra.cheque ? { ...extra.cheque, state: 'pending' } : null;
                const trx = extra.trx ? String(extra.trx).trim() : '';
                const waits = shared || !!cheque; // nothing moves yet
                setState((s) => {
                    const o = s.supplierOutletBook.find((x) => x.id === outletId);
                    const left = Math.max(0, (o?.outstanding || 0) - (waits ? 0 : amount));
                    const from = s.sup_profile?.name || 'Rahman Medicine';
                    const how = cheque ? `চেক ${cheque.no}, ${cheque.bank}, ${cheque.date}` : trx ? `${method} ${trx}` : by;
                    const text = cheque ? `${from}: ${taka(amount)}-এর চেক পেয়েছি (${how})। জমা হলে বাকি কমবে — এখন বাকি ${taka(left)}।` : `${from}: ${taka(amount)} পেয়েছি (${how}), ধন্যবাদ। এখন বাকি ${taka(left)}।`;
                    return {
                        ...s,
                        supplierOutletBook: waits ? s.supplierOutletBook : upd(s.supplierOutletBook, outletId, () => ({ outstanding: left })),
                        sup_collections: [{ id, outletId, pharmacy: o?.name, amount, method, by, at: now(), ...(trx ? { trx } : {}), ...(cheque ? { cheque } : {}), ...(waits ? { status: 'pending' } : {}) }, ...s.sup_collections],
                        // shop not on the app: it gets a receipt by SMS at once (its only proof of paying)
                        ...(shared ? {} : { sup_smsOut: [{ id: `SMS-${id}`, at: now(), to: o?.name, phone: o?.phone, text }, ...(s.sup_smsOut || [])] }),
                    };
                });
                notify(cheque ? `${taka(amount)}-এর চেক লেখা হলো — ব্যাংকে জমা হলে "জমা হয়েছে" চাপুন, তখন বাকি কমবে` : shared ? `${taka(amount)} লেখা হয়েছে — দোকান অ্যাপে "ঠিক আছে" দিলেই দুই দিকের বাকি কমবে` : `${taka(amount)} নেওয়া হলো — দোকানকে রসিদ SMS গেছে`);
            },

            sup_addVisit: (visit) => {
                setState((s) => ({
                    ...s,
                    sup_visits: [{ id: nextId('VS'), at: now(), ...visit }, ...s.sup_visits],
                    supplierTeam: upd(s.supplierTeam, visit.mrId, (m) => ({ visitsToday: (m.visitsToday || 0) + 1, ordersToday: (m.ordersToday || 0) + (visit.order ? 1 : 0) })),
                    supplierOutletBook: s.supplierOutletBook.map((o) => (o.name === visit.outlet ? { ...o, lastVisit: now().slice(0, 10) } : o)),
                }));
                notify('ভিজিট লগ হয়েছে');
            },

            /* ---------- Partner portal ---------- */

            ptn_addLead: (lead) => {
                const id = nextId('LD');
                setState((s) => ({ ...s, ptn_leads: [{ id, at: now(), status: 'discovered', notes: lead.note ? [{ at: now(), text: lead.note }] : [], onboarding: lead.kind === 'pharmacy' ? ob(false, false, false, false) : undefined, ...lead }, ...s.ptn_leads] }));
                notify('Lead যোগ হয়েছে');
                return id;
            },

            ptn_addNote: (id, text) => {
                setState((s) => ({ ...s, ptn_leads: upd(s.ptn_leads, id, (l) => ({ notes: [...(l.notes || []), { at: now(), text }] })) }));
                notify('ভিজিট নোট সেভ হয়েছে');
            },

            /**
             * Pipeline move. trial → shows in Admin as a trial pharmacy. "paid" is NOT the partner's to set (a partner
             * marking their own shop paid = a commission with no money behind it): it happens when the shop's first plan
             * invoice is paid (`adm_markInvoicePaid` / the shop paying by bKash). `{ demoPay }` = the demo button that
             * plays "the shop paid its first month by bKash" through that same path.
             */
            ptn_setLeadStatus: (id, status, { demoPay = false } = {}) => {
                const lead = getState().ptn_leads.find((l) => l.id === id);
                if (!lead) return;
                if (status === 'paid' && lead.kind === 'pharmacy' && !demoPay) {
                    notify('দোকান প্ল্যানের টাকা দিলে নিজে থেকেই “টাকা দিয়েছে” হবে, কমিশনও তখন আসবে', 'info');
                    return;
                }
                const phOf = (s) => s.adm_pharmacies.find((p) => phoneKey(p.phone) === phoneKey(lead.phone));
                setState((s) => {
                    const next = { ...s, ptn_leads: upd(s.ptn_leads, id, { status: status === 'paid' ? lead.status : status }) };
                    if (lead.kind === 'pharmacy' && (status === 'trial' || status === 'paid') && !phOf(s)) {
                        next.adm_pharmacies = [{ id: nextId('PH'), name: lead.name, owner: lead.owner, phone: lead.phone, division: lead.division || '—', district: lead.district || '—', area: lead.area, plan: 'starter', status: 'trial', renewal: daysFromNow(14), joined: daysFromNow(0), outlets: 1, staff: 1, usage: { invoices: 0, skus: 0, aiScans: 0 }, licence: '—', partner: s.ptn_profile.id }, ...s.adm_pharmacies];
                    }
                    if (status === 'paid') {
                        // demo: the shop pays its first month by bKash → a paid invoice → the same first-payment path
                        const ph = phOf(next);
                        const inv = { id: nextId('SINV'), orgId: ph.id, org: ph.name, item: 'Starter — প্রথম মাস', amount: PLAN_STARTER, status: 'paid', method: 'bKash', date: now().slice(0, 10), paidAt: now() };
                        return partnerOnPayment({ ...next, adm_invoices: [inv, ...next.adm_invoices] }, ph, inv);
                    }
                    return next;
                });
                notify(status === 'paid' ? `দোকান প্রথম মাসের টাকা দিয়েছে — কমিশন ${taka(firstCommission(PLAN_STARTER, rulesOf(getState())))} অনুমোদিত (ইনভয়েস প্রমাণ) — এরপর ১২ মাস প্রতি মাসের টাকার ${rulesOf(getState()).monthlyPct}%ও আপনার` : status === 'trial' ? 'Trial চালু — Admin-এ নতুন ফার্মেসি দেখা যাচ্ছে' : 'স্ট্যাটাস আপডেট হয়েছে');
            },

            /**
             * Admin marks a plan invoice paid — only with proof: method (bKash / Nagad / Bank / Cash) + reference
             * (TrxID / bank ref / cash receipt no.). Paying moves money (a partner's shop → its commission comes by
             * itself), so the ref + who marked it are kept on the invoice and in the audit log.
             */
            adm_markInvoicePaid: (invId, method, ref) => {
                const proof = String(ref || '').trim();
                if (!method || !proof) return notify('কীভাবে টাকা এসেছে আর TrxID / রসিদ নম্বর লিখুন', 'error');
                const by = getState().session?.userName || ADMIN_ACTOR;
                setState((s) => {
                    const inv = s.adm_invoices.find((i) => i.id === invId);
                    if (!inv || inv.status === 'paid') return s;
                    const patch = { status: 'paid', method, ref: method === 'Cash' ? proof : proof.toUpperCase(), paidBy: by, paidAt: now() };
                    const s1 = { ...s, adm_invoices: upd(s.adm_invoices, invId, patch), adm_audit: auditRow(s, `Invoice paid — ${method} · ${patch.ref}`, `${inv.id} · ${inv.org}`, by) };
                    return partnerOnPayment(s1, s.adm_pharmacies.find((p) => p.id === inv.orgId), { ...inv, ...patch });
                });
                notify('পেইড করা হলো — প্রমাণ সেভ হয়েছে', 'success');
            },

            /** A changed payout bKash number holds payouts for 48 hours (ptn_profile.payoutHoldUntil). */
            ptn_requestPayout: (amount) => {
                const until = getState().ptn_profile?.payoutHoldUntil;
                if (until && new Date(until) > new Date()) return notify('bKash নম্বর বদলানো হয়েছে — ৪৮ ঘণ্টা পর টাকা তুলতে পারবেন', 'error');
                setState((s) => ({ ...s, ptn_payouts: [{ id: nextId('PO-P'), partnerId: s.ptn_profile.id, amount, method: 'bKash', to: s.ptn_profile.bkash, status: 'requested', at: now() }, ...s.ptn_payouts] }));
                notify(`${taka(amount)} তোলার অনুরোধ গেছে — হিসাব বিভাগ যাচাই করে bKash-এ পাঠাবে`);
            },

            /**
             * Payout sent — only with the bKash TrxID (proof both sides can check) and only to a KYC-verified partner.
             * The oldest approved commissions covered by all money sent so far become "হাতে পেয়েছেন".
             */
            adm_payPartnerPayout: (id, trx) => {
                const s0 = getState();
                const po = s0.ptn_payouts.find((p) => p.id === id);
                const partner = s0.adm_partners.find((p) => p.id === (po?.partnerId || s0.ptn_profile.id));
                if (!po || po.status === 'paid') return;
                if (partner && partner.kyc !== 'verified') return notify('পার্টনারের KYC যাচাই হয়নি — আগে KYC, তারপর টাকা', 'error');
                if (!String(trx || '').trim()) return notify('bKash TrxID লিখুন', 'error');
                setState((s) => {
                    const payouts = upd(s.ptn_payouts, id, { status: 'paid', trx: String(trx).trim().toUpperCase(), paidAt: now() });
                    let left = payouts.filter((p) => p.status === 'paid').reduce((a, p) => a + p.amount, 0);
                    const order = [...s.ptn_commissions].filter((c) => c.status !== 'pending').sort((a, b) => String(a.at).localeCompare(String(b.at)));
                    const paidIds = new Set();
                    for (const c of order) {
                        if (left < c.amount) break;
                        left -= c.amount;
                        paidIds.add(c.id);
                    }
                    return { ...s, ptn_payouts: payouts, ptn_commissions: s.ptn_commissions.map((c) => (paidIds.has(c.id) ? { ...c, status: 'paid' } : c)) };
                });
                notify(`${taka(po.amount)} bKash-এ পাঠানো হয়েছে · TrxID ${String(trx).trim().toUpperCase()}`, 'success');
            },
        };
    },
};
