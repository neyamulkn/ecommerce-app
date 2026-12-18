// Static seed data for the prototype. Brands, generics and companies are real
// Bangladeshi products; prices are illustrative, not an official price list.
// Shapes mirror what the API will return later (base units everywhere).

import { daysFromNow } from '../lib/format';

const tab = (box, strip) => [
    { unit: 'Box', base: box },
    { unit: 'Strip', base: strip },
    { unit: 'Tablet', base: 1 },
];
const cap = (box, strip) => [
    { unit: 'Box', base: box },
    { unit: 'Strip', base: strip },
    { unit: 'Capsule', base: 1 },
];

// mrp / cost are per BASE unit (one tablet, one bottle …). maxDisc = safe max discount %.
// nameBn / genericBn = Bangla pronunciation shown under the English name on patient screens;
// aliases = spellings people actually type (search only). See src/lib/names.js + src/lib/search.js.
export const medicines = [
    { id: 1, brand: 'Napa 500', nameBn: 'নাপা ৫০০', aliases: ['napa', 'nappa', 'paracetamol 500', 'জ্বরের ওষুধ'], generic: 'Paracetamol', genericBn: 'প্যারাসিটামল', strength: '500 mg', form: 'Tablet', company: 'Beximco', category: 'Pain & Fever', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 1.2, cost: 1.02, maxDisc: 5, rack: 'A-01', reorder: 600, rx: false },
    { id: 2, brand: 'Napa Extra', nameBn: 'নাপা এক্সট্রা', aliases: ['napa extra', 'napa x', 'নাপা এক্সটা'], generic: 'Paracetamol + Caffeine', genericBn: 'প্যারাসিটামল + ক্যাফেইন', strength: '500/65 mg', form: 'Tablet', company: 'Beximco', category: 'Pain & Fever', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 2.5, cost: 2.1, maxDisc: 6, rack: 'A-01', reorder: 480, rx: false },
    { id: 3, brand: 'Seclo 20', nameBn: 'সেক্লো ২০', aliases: ['seclo', 'secklo', 'সেকলো', 'গ্যাস্ট্রিকের ওষুধ'], generic: 'Omeprazole', genericBn: 'ওমিপ্রাজল', strength: '20 mg', form: 'Capsule', company: 'Square', category: 'Gastric', pack: cap(100, 10), sell: ['Box', 'Strip', 'Capsule'], mrp: 6, cost: 4.9, maxDisc: 10, rack: 'B-02', reorder: 300, rx: false },
    { id: 4, brand: 'Sergel 20', nameBn: 'সারজেল ২০', aliases: ['sergel', 'sargel', 'সার্জেল'], generic: 'Esomeprazole', genericBn: 'ইসোমিপ্রাজল', strength: '20 mg', form: 'Capsule', company: 'Healthcare', category: 'Gastric', pack: cap(60, 10), sell: ['Box', 'Strip', 'Capsule'], mrp: 7, cost: 5.6, maxDisc: 12, rack: 'B-02', reorder: 240, rx: false },
    { id: 5, brand: 'Maxpro 20', nameBn: 'ম্যাক্সপ্রো ২০', aliases: ['maxpro', 'max pro', 'ম্যাক্স প্রো'], generic: 'Esomeprazole', genericBn: 'ইসোমিপ্রাজল', strength: '20 mg', form: 'Tablet', company: 'Renata', category: 'Gastric', pack: tab(50, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 7, cost: 5.7, maxDisc: 12, rack: 'B-03', reorder: 200, rx: false },
    { id: 6, brand: 'Fexo 120', nameBn: 'ফেক্সো ১২০', aliases: ['fexo', 'fexso', 'এলার্জির ওষুধ'], generic: 'Fexofenadine', genericBn: 'ফেক্সোফেনাডিন', strength: '120 mg', form: 'Tablet', company: 'Square', category: 'Allergy', pack: tab(50, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 9, cost: 7.3, maxDisc: 12, rack: 'C-01', reorder: 150, rx: false },
    { id: 7, brand: 'Monas 10', nameBn: 'মোনাস ১০', aliases: ['monas', 'monus'], generic: 'Montelukast', genericBn: 'মন্টেলুকাস্ট', strength: '10 mg', form: 'Tablet', company: 'ACME', category: 'Respiratory', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 16, cost: 12.8, maxDisc: 15, rack: 'C-02', reorder: 90, rx: true },
    { id: 8, brand: 'Azithrocin 500', nameBn: 'অ্যাজিথ্রোসিন ৫০০', aliases: ['azithro', 'azith', 'এজিথ্রোসিন'], generic: 'Azithromycin', genericBn: 'অ্যাজিথ্রোমাইসিন', strength: '500 mg', form: 'Tablet', company: 'Beximco', category: 'Antibiotic', pack: tab(12, 3), sell: ['Box', 'Strip', 'Tablet'], mrp: 45, cost: 37, maxDisc: 10, rack: 'D-01', reorder: 30, rx: true },
    { id: 9, brand: 'Comet 500', nameBn: 'কমেট ৫০০', aliases: ['comet', 'kamet', 'ডায়াবেটিসের ওষুধ'], generic: 'Metformin', genericBn: 'মেটফরমিন', strength: '500 mg', form: 'Tablet', company: 'Square', category: 'Diabetes', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 4, cost: 3.2, maxDisc: 10, rack: 'E-01', reorder: 300, rx: true },
    { id: 10, brand: 'Bislol 2.5', nameBn: 'বিসলল ২.৫', aliases: ['bislol', 'bisolol', 'প্রেশারের ওষুধ'], generic: 'Bisoprolol', genericBn: 'বিসোপ্রোলল', strength: '2.5 mg', form: 'Tablet', company: 'Incepta', category: 'Cardiac', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 8, cost: 6.4, maxDisc: 10, rack: 'E-02', reorder: 90, rx: true },
    { id: 11, brand: 'Ceevit 250', nameBn: 'সিভিট ২৫০', aliases: ['ceevit', 'cevit', 'c vit', 'vitamin c', 'সি ভিট'], generic: 'Vitamin C', genericBn: 'ভিটামিন সি', strength: '250 mg', form: 'Chewable Tablet', company: 'Square', category: 'Vitamin', pack: tab(150, 15), sell: ['Box', 'Strip', 'Tablet'], mrp: 1.4, cost: 1.12, maxDisc: 10, rack: 'F-01', reorder: 300, rx: false },
    { id: 12, brand: 'Napa Syrup', nameBn: 'নাপা সিরাপ', aliases: ['napa syrup', 'napa sirap', 'বাচ্চার জ্বরের সিরাপ'], generic: 'Paracetamol', genericBn: 'প্যারাসিটামল', strength: '120 mg/5 ml', form: 'Syrup 60 ml', company: 'Beximco', category: 'Pain & Fever', pack: [{ unit: 'Carton', base: 24 }, { unit: 'Bottle', base: 1 }], sell: ['Bottle'], mrp: 40, cost: 33, maxDisc: 5, rack: 'G-01', reorder: 24, rx: false },
    { id: 13, brand: 'Orsaline-N', nameBn: 'ওরস্যালাইন-এন', aliases: ['orsaline', 'orsalin', 'saline', 'ors', 'স্যালাইন', 'খাবার স্যালাইন'], generic: 'Oral Rehydration Salt', genericBn: 'খাবার স্যালাইন', strength: '10.25 g', form: 'Sachet', company: 'SMC', category: 'Gastro', pack: [{ unit: 'Box', base: 20 }, { unit: 'Sachet', base: 1 }], sell: ['Box', 'Sachet'], mrp: 6, cost: 5, maxDisc: 3, rack: 'G-02', reorder: 100, rx: false },
    { id: 14, brand: 'Savlon Liquid 100 ml', nameBn: 'স্যাভলন লিকুইড ১০০ মিলি', aliases: ['savlon', 'savlone', 'স্যাভলন', 'সেভলন'], generic: 'Antiseptic', genericBn: 'জীবাণুনাশক', strength: '—', form: 'Liquid', company: 'ACI', category: 'Non-medicine', pack: [{ unit: 'Carton', base: 48 }, { unit: 'Bottle', base: 1 }], sell: ['Bottle'], mrp: 80, cost: 66, maxDisc: 8, rack: 'H-01', reorder: 12, rx: false, nonMedicine: true },
    // Same generic as Azithrocin → shown as substitute when Azithrocin is out of stock.
    { id: 15, brand: 'Zimax 500', nameBn: 'জিম্যাক্স ৫০০', aliases: ['zimax', 'zimex', 'জিমেক্স'], generic: 'Azithromycin', genericBn: 'অ্যাজিথ্রোমাইসিন', strength: '500 mg', form: 'Tablet', company: 'Square', category: 'Antibiotic', pack: tab(12, 3), sell: ['Box', 'Strip', 'Tablet'], mrp: 40, cost: 33, maxDisc: 10, rack: 'D-01', reorder: 30, rx: true },
    // Controlled (psychotropic) — sale needs prescription + controlled-drug register entry.
    { id: 16, brand: 'Rivotril 0.5', nameBn: 'রিভোট্রিল ০.৫', aliases: ['rivotril', 'rivo', 'রিভো'], generic: 'Clonazepam', genericBn: 'ক্লোনাজেপাম', strength: '0.5 mg', form: 'Tablet', company: 'Radiant', category: 'Neuro / Psychiatric', pack: tab(100, 10), sell: ['Strip', 'Tablet'], mrp: 9, cost: 7.2, maxDisc: 0, rack: 'X-01 (তালাবদ্ধ)', reorder: 50, rx: true, controlled: true },
    // More Azithromycin 500 brands → Azithrocin (out of stock) has SEVERAL alternatives: the POS shows them as a list
    { id: 17, brand: 'Tridosil 500', nameBn: 'ট্রাইডোসিল ৫০০', aliases: ['tridosil', 'ট্রাইডো'], generic: 'Azithromycin', genericBn: 'অ্যাজিথ্রোমাইসিন', strength: '500 mg', form: 'Tablet', company: 'Incepta', category: 'Antibiotic', pack: tab(12, 3), sell: ['Box', 'Strip', 'Tablet'], mrp: 42, cost: 34.5, maxDisc: 10, rack: 'D-02', reorder: 30, rx: true },
    { id: 18, brand: 'Azin 500', nameBn: 'অ্যাজিন ৫০০', aliases: ['azin', 'এজিন'], generic: 'Azithromycin', genericBn: 'অ্যাজিথ্রোমাইসিন', strength: '500 mg', form: 'Tablet', company: 'ACME', category: 'Antibiotic', pack: tab(12, 3), sell: ['Box', 'Strip', 'Tablet'], mrp: 45, cost: 36, maxDisc: 10, rack: 'D-02', reorder: 30, rx: true },
    // ---- everyday shelf (2026-11-22): more of what a Bangladeshi pharmacy sells every day. Brands that the demo keeps
    // OFF the shelf on purpose (Global list "দোকানে তোলা নেই": Alatrol, Losectil, Cef-3, Calbo-D, Amodis; Ace 500, Tofen in import / new-medicine demos) are not added. ----
    { id: 19, brand: 'Napa Rapid', nameBn: 'নাপা র‍্যাপিড', aliases: ['napa rapid', 'নাপা রেপিড'], generic: 'Paracetamol', genericBn: 'প্যারাসিটামল', strength: '500 mg', form: 'Tablet', company: 'Beximco', category: 'Pain & Fever', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 1.5, cost: 1.25, maxDisc: 5, rack: 'A-01', reorder: 400, rx: false },
    { id: 20, brand: 'Clofenac 50', nameBn: 'ক্লোফেনাক ৫০', aliases: ['clofenac', 'diclofenac', 'ব্যথার ওষুধ'], generic: 'Diclofenac Sodium', genericBn: 'ডাইক্লোফেনাক', strength: '50 mg', form: 'Tablet', company: 'Square', category: 'Pain & Fever', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 1.5, cost: 1.2, maxDisc: 8, rack: 'A-02', reorder: 200, rx: false },
    { id: 21, brand: 'Indever 10', nameBn: 'ইনডেভার ১০', aliases: ['indever', 'propranolol', 'বুক ধড়ফড়ের ওষুধ'], generic: 'Propranolol', genericBn: 'প্রোপ্রানোলল', strength: '10 mg', form: 'Tablet', company: 'ACI', category: 'Cardiac', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 1.2, cost: 0.95, maxDisc: 8, rack: 'E-02', reorder: 200, rx: true },
    { id: 22, brand: 'Fenadin 120', nameBn: 'ফেনাডিন ১২০', aliases: ['fenadin', 'ফেনাডিন'], generic: 'Fexofenadine', genericBn: 'ফেক্সোফেনাডিন', strength: '120 mg', form: 'Tablet', company: 'Renata', category: 'Allergy', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 8, cost: 6.5, maxDisc: 10, rack: 'C-01', reorder: 90, rx: false },
    { id: 23, brand: 'Emistat 8', nameBn: 'ইমিস্ট্যাট ৮', aliases: ['emistat', 'ondansetron', 'বমির ওষুধ'], generic: 'Ondansetron', genericBn: 'অনডানসেট্রন', strength: '8 mg', form: 'Tablet', company: 'Incepta', category: 'Gastric', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 10, cost: 8.1, maxDisc: 10, rack: 'B-03', reorder: 60, rx: false },
    { id: 24, brand: 'Neuro-B', nameBn: 'নিউরো-বি', aliases: ['neuro b', 'vitamin b', 'ভিটামিন বি'], generic: 'Vitamin B1 + B6 + B12', genericBn: 'ভিটামিন বি১ + বি৬ + বি১২', strength: '100/200/200 mcg', form: 'Tablet', company: 'Square', category: 'Vitamin', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 4, cost: 3.2, maxDisc: 10, rack: 'F-01', reorder: 200, rx: false },
    { id: 25, brand: 'Pantonix 20', nameBn: 'প্যান্টোনিক্স ২০', aliases: ['pantonix', 'pantoprazole', 'প্যান্টনিক্স'], generic: 'Pantoprazole', genericBn: 'প্যান্টোপ্রাজল', strength: '20 mg', form: 'Tablet', company: 'Incepta', category: 'Gastric', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 5, cost: 4.1, maxDisc: 10, rack: 'B-03', reorder: 200, rx: false },
    { id: 26, brand: 'Omidon 10', nameBn: 'ওমিডন ১০', aliases: ['omidon', 'domperidone', 'বমির ওষুধ'], generic: 'Domperidone', genericBn: 'ডমপেরিডন', strength: '10 mg', form: 'Tablet', company: 'Incepta', category: 'Gastric', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 2.5, cost: 2.0, maxDisc: 10, rack: 'B-03', reorder: 150, rx: false },
    { id: 27, brand: 'Bextram Gold', nameBn: 'বেক্সট্রাম গোল্ড', aliases: ['bextram', 'multivitamin', 'মাল্টিভিটামিন'], generic: 'Multivitamin + Minerals', genericBn: 'মাল্টিভিটামিন', strength: '—', form: 'Tablet', company: 'Beximco', category: 'Vitamin', pack: tab(30, 15), sell: ['Box', 'Strip', 'Tablet'], mrp: 8, cost: 6.4, maxDisc: 10, rack: 'F-02', reorder: 60, rx: false },
    { id: 28, brand: 'Levox 500', nameBn: 'লেভক্স ৫০০', aliases: ['levox', 'levofloxacin', 'লেভোক্স'], generic: 'Levofloxacin', genericBn: 'লেভোফ্লক্সাসিন', strength: '500 mg', form: 'Tablet', company: 'Square', category: 'Antibiotic', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 15, cost: 12.2, maxDisc: 10, rack: 'D-03', reorder: 60, rx: true },
    { id: 30, brand: 'Tufnil 200', nameBn: 'টাফনিল ২০০', aliases: ['tufnil', 'tolfenamic', 'মাথাব্যথার ওষুধ'], generic: 'Tolfenamic Acid', genericBn: 'টলফেনামিক অ্যাসিড', strength: '200 mg', form: 'Tablet', company: 'Eskayef', category: 'Pain & Fever', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 10, cost: 8.1, maxDisc: 8, rack: 'A-02', reorder: 60, rx: false },
    { id: 31, brand: 'Osartil 50', nameBn: 'ওসারটিল ৫০', aliases: ['osartil', 'losartan', 'প্রেশারের ওষুধ'], generic: 'Losartan Potassium', genericBn: 'লোসারটান', strength: '50 mg', form: 'Tablet', company: 'Incepta', category: 'Cardiac', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 8, cost: 6.5, maxDisc: 10, rack: 'E-02', reorder: 90, rx: true },
    { id: 32, brand: 'Amdocal 5', nameBn: 'এমডোকাল ৫', aliases: ['amdocal', 'amlodipine', 'এমলোডিপিন'], generic: 'Amlodipine', genericBn: 'অ্যামলোডিপিন', strength: '5 mg', form: 'Tablet', company: 'Beximco', category: 'Cardiac', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 5, cost: 4.0, maxDisc: 10, rack: 'E-02', reorder: 90, rx: true },
    { id: 33, brand: 'Atova 10', nameBn: 'এটোভা ১০', aliases: ['atova', 'atorvastatin', 'কোলেস্টেরলের ওষুধ'], generic: 'Atorvastatin', genericBn: 'অ্যাটোরভাস্ট্যাটিন', strength: '10 mg', form: 'Tablet', company: 'Beximco', category: 'Cardiac', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 10, cost: 8.1, maxDisc: 10, rack: 'E-03', reorder: 60, rx: true },
    { id: 34, brand: 'Ecosprin 75', nameBn: 'ইকোস্প্রিন ৭৫', aliases: ['ecosprin', 'aspirin', 'ইকোসপ্রিন'], generic: 'Aspirin', genericBn: 'অ্যাসপিরিন', strength: '75 mg', form: 'Tablet', company: 'ACI', category: 'Cardiac', pack: tab(100, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 0.8, cost: 0.65, maxDisc: 5, rack: 'E-03', reorder: 200, rx: false },
    { id: 35, brand: 'Amaryl 2', nameBn: 'অ্যামারিল ২', aliases: ['amaryl', 'glimepiride', 'ডায়াবেটিসের ওষুধ'], generic: 'Glimepiride', genericBn: 'গ্লিমেপিরাইড', strength: '2 mg', form: 'Tablet', company: 'Sanofi', category: 'Diabetes', pack: tab(30, 10), sell: ['Box', 'Strip', 'Tablet'], mrp: 15, cost: 12.3, maxDisc: 8, rack: 'E-01', reorder: 60, rx: true },
    { id: 37, brand: 'Adovas Syrup 100 ml', nameBn: 'এডোভাস সিরাপ ১০০ মিলি', aliases: ['adovas', 'কাশির সিরাপ', 'এডভাস'], generic: 'Adhatoda vasica (herbal)', genericBn: 'বাসক পাতা (ভেষজ)', strength: '100 ml', form: 'Syrup 100 ml', company: 'Square', category: 'Respiratory', pack: [{ unit: 'Carton', base: 24 }, { unit: 'Bottle', base: 1 }], sell: ['Bottle'], mrp: 85, cost: 69, maxDisc: 5, rack: 'G-01', reorder: 12, rx: false },
    { id: 38, brand: 'Hexisol Hand Rub 250 ml', nameBn: 'হেক্সিসল হ্যান্ড রাব ২৫০ মিলি', aliases: ['hexisol', 'hand rub', 'স্যানিটাইজার'], generic: 'Hand rub (sanitizer)', genericBn: 'হাত জীবাণুমুক্ত', strength: '—', form: 'Liquid', company: 'ACI', category: 'Non-medicine', pack: [{ unit: 'Carton', base: 24 }, { unit: 'Bottle', base: 1 }], sell: ['Bottle'], mrp: 120, cost: 98, maxDisc: 8, rack: 'H-01', reorder: 6, rx: false, nonMedicine: true },
];

// Demo barcodes (pack-level EAN-13 + the pharmacy's own label codes) used by the camera-scan demo.
export const barcodes = [
    { code: '8941100500115', medicineId: 1, unit: 'Box' },
    { code: '8941100500122', medicineId: 1, unit: 'Strip' },
    { code: '8941100510114', medicineId: 2, unit: 'Strip' },
    { code: '8941161200207', medicineId: 3, unit: 'Strip' },
    { code: '8941161200801', medicineId: 6, unit: 'Strip' },
    { code: '8941100514006', medicineId: 12, unit: 'Bottle' },
    { code: '8941106000013', medicineId: 13, unit: 'Sachet' },
    { code: 'SHF-000014', medicineId: 14, unit: 'Bottle' },
];

// Batch stock (base units). FEFO = lowest expiry first.
export const batches = [
    { id: 101, medicineId: 1, batch: 'NP2408', expiry: daysFromNow(410), qty: 1840, cost: 1.0 },
    { id: 102, medicineId: 1, batch: 'NP2311', expiry: daysFromNow(48), qty: 210, cost: 1.0 },
    { id: 103, medicineId: 2, batch: 'NX2402', expiry: daysFromNow(300), qty: 420, cost: 2.1 },
    { id: 104, medicineId: 3, batch: 'SC2405', expiry: daysFromNow(520), qty: 1160, cost: 4.9 },
    { id: 105, medicineId: 4, batch: 'SG2403', expiry: daysFromNow(260), qty: 180, cost: 5.6 },
    { id: 106, medicineId: 5, batch: 'MX2401', expiry: daysFromNow(75), qty: 140, cost: 5.7 },
    { id: 107, medicineId: 6, batch: 'FX2406', expiry: daysFromNow(610), qty: 320, cost: 7.3 },
    { id: 108, medicineId: 7, batch: 'MN2310', expiry: daysFromNow(22), qty: 18, cost: 12.8 },
    // Azithrocin (8) — out of stock on purpose: its last batch sold out (qty 0 kept) → a real "স্টকে নেই", not "গোনা হয়নি"
    { id: 109, medicineId: 8, batch: 'AZ2404', expiry: daysFromNow(300), qty: 0, cost: 37 },
    { id: 110, medicineId: 9, batch: 'CM2404', expiry: daysFromNow(380), qty: 860, cost: 3.2 },
    { id: 111, medicineId: 10, batch: 'BS2312', expiry: daysFromNow(-6), qty: 20, cost: 6.4 },
    { id: 112, medicineId: 10, batch: 'BS2405', expiry: daysFromNow(450), qty: 70, cost: 6.4 },
    { id: 113, medicineId: 11, batch: 'CV2402', expiry: daysFromNow(140), qty: 1350, cost: 1.12 },
    { id: 114, medicineId: 12, batch: 'NS2404', expiry: daysFromNow(330), qty: 31, cost: 33 },
    { id: 115, medicineId: 13, batch: 'OR2405', expiry: daysFromNow(700), qty: 260, cost: 5 },
    { id: 116, medicineId: 14, batch: 'SV2401', expiry: daysFromNow(900), qty: 9, cost: 66 },
    { id: 117, medicineId: 15, batch: 'ZX2503', expiry: daysFromNow(520), qty: 48, cost: 33 },
    { id: 118, medicineId: 16, batch: 'RV2502', expiry: daysFromNow(410), qty: 300, cost: 7.2 },
    { id: 121, medicineId: 17, batch: 'TD2504', expiry: daysFromNow(480), qty: 36, cost: 34.5 },
    { id: 122, medicineId: 18, batch: 'AZ2502', expiry: daysFromNow(300), qty: 9, cost: 36 },
    // Near-expiry stock for the 30 / 31–60 / 61–90 day buckets
    { id: 119, medicineId: 11, batch: 'CV2311', expiry: daysFromNow(26), qty: 150, cost: 1.1 },
    { id: 120, medicineId: 6, batch: 'FX2312', expiry: daysFromNow(58), qty: 40, cost: 7.1 },
    // everyday shelf stock (some low, some near expiry — like a real shelf)
    { id: 123, medicineId: 19, batch: 'NR2504', expiry: daysFromNow(540), qty: 1200, cost: 1.0 },
    { id: 124, medicineId: 20, batch: 'CF2503', expiry: daysFromNow(400), qty: 600, cost: 1.2 },
    { id: 125, medicineId: 21, batch: 'IN2502', expiry: daysFromNow(380), qty: 500, cost: 0.95 },
    { id: 126, medicineId: 22, batch: 'FN2505', expiry: daysFromNow(510), qty: 150, cost: 6.5 },
    { id: 127, medicineId: 23, batch: 'EM2501', expiry: daysFromNow(44), qty: 60, cost: 8.1 },
    { id: 128, medicineId: 24, batch: 'NB2504', expiry: daysFromNow(460), qty: 400, cost: 3.2 },
    { id: 129, medicineId: 25, batch: 'PN2503', expiry: daysFromNow(420), qty: 500, cost: 4.1 },
    { id: 130, medicineId: 26, batch: 'OD2502', expiry: daysFromNow(350), qty: 90, cost: 2.0 },
    { id: 131, medicineId: 27, batch: 'BX2504', expiry: daysFromNow(600), qty: 90, cost: 6.4 },
    { id: 132, medicineId: 28, batch: 'LV2503', expiry: daysFromNow(330), qty: 120, cost: 12.2 },
    { id: 134, medicineId: 30, batch: 'TU2504', expiry: daysFromNow(300), qty: 150, cost: 8.1 },
    { id: 135, medicineId: 31, batch: 'OS2502', expiry: daysFromNow(400), qty: 240, cost: 6.5 },
    { id: 136, medicineId: 32, batch: 'AD2503', expiry: daysFromNow(450), qty: 300, cost: 4.0 },
    { id: 137, medicineId: 33, batch: 'AT2501', expiry: daysFromNow(70), qty: 60, cost: 8.1 },
    { id: 138, medicineId: 34, batch: 'EC2505', expiry: daysFromNow(620), qty: 700, cost: 0.65 },
    { id: 139, medicineId: 35, batch: 'AY2503', expiry: daysFromNow(390), qty: 45, cost: 12.3 },
    { id: 141, medicineId: 37, batch: 'AV2502', expiry: daysFromNow(280), qty: 14, cost: 69 },
    { id: 142, medicineId: 38, batch: 'HX2503', expiry: daysFromNow(700), qty: 4, cost: 98 },
];

export const suppliers = [
    { id: 1, name: 'Rahman Medicine Distribution', phone: '01712-345678', companies: ['Beximco', 'Square'], status: 'connected', preferred: true, due: 18500, lastPurchase: daysFromNow(-3), eta: 'আজ ২–৩ ঘণ্টায়', sameDay: true },
    { id: 2, name: 'ABC Pharma Distributor', phone: '01819-456123', companies: ['Healthcare', 'Renata'], status: 'connected', preferred: false, due: 6200, lastPurchase: daysFromNow(-9), eta: 'আজ সন্ধ্যা', sameDay: true },
    { id: 3, name: 'Square Depot — Mirpur', phone: '01700-112233', companies: ['Square'], status: 'local', preferred: false, due: 0, lastPurchase: daysFromNow(-15), eta: 'আগামীকাল সকাল', sameDay: false },
    { id: 4, name: 'Karim Enterprise', phone: '01911-778899', companies: ['ACME', 'Incepta'], status: 'invited', preferred: false, due: 28000, lastPurchase: daysFromNow(-28), eta: 'আজ বিকেল ৫টা', sameDay: true },
    { id: 5, name: 'SMC Area Dealer', phone: '01555-667788', companies: ['SMC', 'ACI'], status: 'local', preferred: false, due: 1450, lastPurchase: daysFromNow(-40), eta: '২ দিন', sameDay: false },
];

export const customers = [
    { id: 0, name: 'Walk-in Customer', phone: '', due: 0, limit: 0 },
    { id: 1, name: 'Abdul Karim', phone: '01711-223344', due: 1240, limit: 5000, since: daysFromNow(-12) },
    { id: 2, name: 'Rokeya Begum', phone: '01822-556677', due: 560, limit: 3000, since: daysFromNow(-4) },
    { id: 3, name: 'Md. Selim', phone: '01933-889900', due: 3150, limit: 3000, since: daysFromNow(-37) },
    { id: 4, name: 'Nasrin Akter', phone: '01644-112299', due: 1350, limit: 2000 }, // নমুনা (v114): her father's 2 app orders on her khata (ORD-482 + ORD-484, ৳1,350) — settled from the app (medicine-care-handoff.md §৬ case 2)
    { id: 5, name: 'Jamal Uddin', phone: '01755-334455', due: 820, limit: 2000, since: daysFromNow(-20) },
];

const at = (dayOffset, h, m) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

// Earlier sales (summary rows). Today's rows include items so they can be reopened.
export const sales = [
    { id: 'INV-1041', at: at(0, 9, 12), customerId: 0, cashier: 'Rahim', items: 3, total: 186, paid: 186, method: 'Cash', profit: 31 },
    { id: 'INV-1042', at: at(0, 9, 48), customerId: 1, cashier: 'Rahim', items: 2, total: 420, paid: 0, method: 'Due', profit: 66 },
    { id: 'INV-1043', at: at(0, 10, 30), customerId: 0, cashier: 'Sumi', items: 5, total: 943, paid: 943, method: 'bKash', profit: 152 },
    { id: 'INV-1044', at: at(0, 11, 5), customerId: 2, cashier: 'Sumi', items: 1, total: 96, paid: 96, method: 'Cash', profit: 14 },
    { id: 'INV-1045', at: at(0, 12, 20), customerId: 0, cashier: 'Rahim', items: 4, total: 612, paid: 612, method: 'Cash', profit: 94 },
];

// Sales totals for the last 7 days (oldest → yesterday) for the trend chart.
export const salesTrend = [
    { day: -7, total: 14820 },
    { day: -6, total: 17240 },
    { day: -5, total: 12960 },
    { day: -4, total: 19310 },
    { day: -3, total: 16480 },
    { day: -2, total: 21150 },
    { day: -1, total: 18630 },
];

export const requests = [
    { id: 'RQ-301', medicineId: 8, name: 'Azithrocin 500', qty: 6, unit: 'Tablet', reason: 'out_of_stock', customer: 'Abdul Karim', phone: '01711-223344', urgent: true, status: 'requested', at: at(0, 10, 2) },
    { id: 'RQ-302', medicineId: 7, name: 'Monas 10', qty: 2, unit: 'Strip', reason: 'low_stock', customer: 'Rokeya Begum', phone: '01822-556677', urgent: false, status: 'ordered', orderedVia: 'phone', supplierId: 4, at: at(-1, 17, 40) }, // told Karim's SR by phone (no app order — the card said "অ্যাপে" with none)
    { id: 'RQ-303', medicineId: null, name: 'Tofen 1 mg', qty: 1, unit: 'Strip', reason: 'unknown', customer: 'Jamal Uddin', phone: '01755-334455', urgent: false, status: 'requested', at: at(-1, 19, 5) },
    { id: 'RQ-304', medicineId: 8, name: 'Azithrocin 500', qty: 3, unit: 'Tablet', reason: 'out_of_stock', customer: 'Walk-in', phone: '01688-000111', urgent: false, status: 'requested', at: at(-2, 12, 15) },
    { id: 'RQ-305', medicineId: 5, name: 'Maxpro 20', qty: 5, unit: 'Strip', reason: 'low_stock', customer: '—', phone: '', urgent: false, status: 'planned', at: at(-2, 9, 0) },
];

export const expenses = [
    { id: 1, at: at(0, 8, 30), head: 'দোকান ভাড়া (অগ্রিম)', amount: 0, category: 'Rent' },
    { id: 2, at: at(0, 13, 10), head: 'বিদ্যুৎ বিল', amount: 1350, category: 'Electricity' },
    { id: 3, at: at(0, 14, 0), head: 'চা-নাস্তা', amount: 120, category: 'Other' },
];

export const register = { openedAt: at(0, 8, 55), openingCash: 2000, cashIn: 0, cashOut: 0 };

export const staff = [
    { id: 1, name: 'Hasan Ali', role: 'Owner' },
    { id: 2, name: 'Rahim', role: 'Cashier' },
    { id: 3, name: 'Sumi', role: 'Pharmacist' },
];

export const pharmacy = {
    name: 'Shifa Pharmacy',
    outlet: 'Main Outlet — Mirpur 10',
    address: 'Mirpur 10, Dhaka',
    plan: 'Pro (Trial: 9 days left)',
    user: staff[0],
};
