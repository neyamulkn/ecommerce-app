# স্বাস্থ্য মাপা — Health check at the counter
**Portal:** Pharmacy · **Menu:** স্বাস্থ্য মাপা (top level, after কাস্টমার) · **Routes:** `/pharmacy/vitals` · **Who:** owner/managers, pharmacist, cashier, sales staff · **Plan/add-on:** every plan (no add-on) · **MVP phase:** 1

## 1. What it does
Almost every Bangladeshi pharmacy already checks BP and sugar, but nothing is written down. This screen records it in seconds and makes it useful: **who → type only what was measured → colour + one plain line → save.** The reading joins the patient's health record (patient portal chart + the doctor's patient page), an SMS goes to the patient automatically, and a red result goes to the Care Desk with the patient and readings already filled in. It is a **measurement, not a diagnosis** (allowed for model pharmacies under the DGDA guideline; ranges to be signed off by the medical advisor).

Why people use it: the patient gets a free history and SMS (no notebook), the doctor sees the trend before the visit, and the pharmacy gets repeat visits from chronic patients plus an optional fee.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| কার মাপ | phone/name search (existing patient) · নতুন রোগী (name, age, phone) · নাম ছাড়াই মাপুন | pick |
| মাপ | 6 tiles: BP (two numbers), sugar (+ খালি পেটে / খাওয়ার ২ ঘণ্টা পর / যেকোনো সময়), temperature °F, SpO2 %, pulse, weight kg. Each tile shows its own dot + state | type |
| Result card (live) | worst level: ঠিক আছে / নজর রাখুন / ডাক্তার দেখান / জরুরি + one line per problem | — |
| SMS row | on by default when there is a phone | toggle |
| আগের মাপ | last 4 readings with ↑↓ vs the previous one | — |
| আজ মাপা হয়েছে | today's list when no one is selected | — |
| Saved card | level, notes, SMS text preview; ডাক্তার দেখান (কেয়ার ডেস্ক) for orange/red, ৯৯৯ for red | পরের জন |
| ফি (owners only, FormPopover) | মাপার জন্য ফি on/off + amount (default off, ৳20 ready) | সেভ |

## 3. User flows
1. Abul Kashem (68, HTN + DM) → cashier types "Abul" → taps him → BP 136/86, sugar 7.2 fasting → "ডাক্তার দেখান (সুগার বেশি)" → সেভ → SMS sent; chart in his son's patient app updates; Dr. sees ↓ trend on the patient page.
2. BP 185/112 → red "জরুরি" → সেভ → **ডাক্তার দেখান (কেয়ার ডেস্ক)** opens a new case at step 2 with Abul + readings in the case's vitals; or ৯৯৯.
3. Unknown walk-in, only BP → "নাম ছাড়াই মাপুন" → saved to today's list only (no record, no SMS).
4. Owner turns the fee on (৳20) → the button becomes "সেভ করে বিলে যান (৳২০)" → POS opens with a "স্বাস্থ্য মাপা" service line (customer usually buys medicine too).

## 4. Business rules
- Only filled fields are saved; BP needs both numbers; at least one field to save.
- Levels (worst wins): BP ≥180/120 or <80/50 → জরুরি; ≥140/90 → ডাক্তার; ≥130/85 or <90/60 → নজর. Sugar (mmol/L) <3.0 or ≥25 → জরুরি; <3.9 or ≥16.7 → ডাক্তার; fasting ≥7.0 / other ≥11.1 → ডাক্তার; fasting ≥6.1 / other ≥7.8 → নজর. Temp ≥104°F → জরুরি; ≥103 or <95 → ডাক্তার; ≥100.4 → নজর. SpO2 <92 → জরুরি; <95 → ডাক্তার. Pulse >140/<40 → জরুরি; >120/<50 → ডাক্তার; >100/<60 → নজর. Weight: no judgement.
- Wording is plain advice, never a disease name; footer "এটা মাপের ফল, রোগ নির্ণয় নয়".
- Fee: the pharmacy's choice, default off, its own POS service line (no discount), platform takes nothing.
- SMS default on when a phone exists; text = pharmacy name + readings + level (+ "ডাক্তার দেখান" for orange/red).
- Readings belong to the patient's shared record (visible to the patient/family and doctors the patient sees); walk-ins without a record stay in the pharmacy's daily log only.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `vital_readings` | `id`, `patient_id null`, `pharmacy_id`, `outlet_id`, `taken_by_user_id`, `bp_sys`, `bp_dia`, `sugar_mmol`, `sugar_when enum(fasting,after,random)`, `temp_f`, `spo2`, `pulse`, `weight_kg`, `level tinyint`, `sms_sent_at`, `created_at` | index `(patient_id, created_at)`; numbers nullable |
| `pharmacy_care_settings` | `+ vitals_fee_on bool`, `vitals_fee` | default off / 20 |
| `sale_service_lines` | `kind = vitals_fee` | existing POS services |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/pharmacy/vitals` | `{ patient_id?, new_patient?, bp?, sugar?, temp?, spo2?, pulse?, weight?, sms }` | `VitalReadingResource { id, level, notes[] }` (level computed server-side) | sellers |
| GET | `/api/v1/pharmacy/vitals?date=today` | — | list | sellers |
| GET | `/api/v1/patients/{id}/vitals` | — | readings (shared record) | patient/family, treating doctor, pharmacy with consent |
| PUT | `/api/v1/pharmacy/care-settings` | `{ vitals_fee_on, vitals_fee }` | settings | owner/manager |

## 7. Backend responsibilities (not visible on screen)
- `VitalsRater` (same thresholds as `lib/vitals.js`) runs on the server — client colour is only a preview.
- `SendVitalsSms` queued job (Bangla text, retry; skip when no phone / opted out).
- Level ≥ 2 for a patient with an active doctor link → notify that doctor's inbox (daily digest, not per reading).
- Chronic patients: no reading for 30 days → refill/follow-up reminder can suggest "প্রেশার মাপিয়ে নিন".
- Audit: who measured, when; edits not allowed (new reading instead).

## 8. Integrations with other modules
Care Desk (prefilled case via `?new=1&patient=&vitals=`; case `vitals` text) · POS (service line when fee on) · Patient portal Records (BP/sugar chart merges pharmacy readings, tagged "ফার্মেসিতে") · Doctor patient page (`VitalsCard`) · SMS gateway · Customers (new patient created as walk-in).

## 9. Edge cases
- Machine error / impossible numbers (e.g. BP 300/20) → still saved as typed; real build: sanity range check with "আবার মাপুন".
- Same patient measured twice in a few minutes → both kept; history shows both.
- Children: adult ranges don't fit → real build hides judgement under 12 years (shows numbers only).
- Patient without consent for sharing → reading stays at the pharmacy only.

## 10. Open questions
- Medical advisor sign-off on ranges and wording; child ranges.
- Should readings feed the doctor automatically or only on the patient's consent toggle?
- BMI (needs height) — worth adding?
- Device integration (Bluetooth BP machine) later?

## 11. Prototype reference
`src/portals/pharmacy/Vitals.jsx` (WhoPicker, FeeSetting), `src/lib/vitals.js` (VLEVEL, RATE, FIELDS, rateReading, filled, show, trend, vitalsForCase, smsText), `src/ui/VitalsCard.jsx` (doctor patient page), `src/portals/patient/Records.jsx` (merged chart), `CareDesk.jsx` (`NewCase initial`, `?patient=&vitals=`); slice `pharmacyCare.js` (`vitals` seed VT-1…8, `pcSaveVitals`, `pc_careSettings.vitalsFeeOn/vitalsFee`); menu `menu.js`, route `routes.jsx`. Store KEY v18.
