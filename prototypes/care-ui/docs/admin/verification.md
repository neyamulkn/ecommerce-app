# যাচাই / Verification
**Portal:** Admin · **Menu:** যাচাই · **Routes:** `/admin/verification` · **Who:** Super Admin, Support (pharmacy/supplier), Medicine Curator or clinician (doctor BMDC) · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
Checks the papers before anyone gets the green "যাচাই করা" badge: pharmacy **drug licence** (DGDA) + trade licence + pharmacist certificate, supplier **wholesale licence** + trade licence, doctor **BMDC registration** + degrees. Approve → badge + SMS; reject → reason + SMS so they can fix and resubmit. Verified status unlocks network features (supplier connections, doctor listing, credit booking, community verified badge).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs অপেক্ষায় / শেষ হয়েছে, filter chips সব ধরন / pharmacy / supplier / doctor | queue | open |
| Request card / drawer | name, kind, reference (DL-CUM-05531, BMDC A-71234 · MBBS (DMC)), submitted time, document list (open each file) | ঠিক আছে / বাতিল |
| Reject FormPopover | reason (quick reasons: ছবি অস্পষ্ট, মেয়াদ শেষ, নাম মেলেনি, নম্বর ভুল) | send |
| EmptyState "সব পরিষ্কার" | nothing pending | — |

## 3. User flows
1. Pharmacy finishes setup wizard (licence number + photo) → `verification_requests` pending.
2. Admin opens it → views documents (signed URLs) → checks DGDA licence number format and expiry (optionally DGDA lookup) → "ঠিক আছে" → confirmAsk → `adm_decideVerification(id, 'approved')` → organization `verified_at` set → SMS "যাচাই সম্পন্ন" → audit "Verification approved".
3. Reject → reason → status `rejected` → SMS with the reason → owner uploads again → new request.
4. Doctor BMDC: curator checks BMDC register → approve → doctor `verified = true` → can be listed.

## 4. Business rules
- Kinds: `pharmacy`, `supplier`, `doctor` (provider has no BMDC: verify LMAF/training certificate + NID; badge text "পল্লী চিকিৎসক — যাচাই করা", never "BMDC").
- Reject needs a reason; reason is sent to the applicant.
- A licence with expiry < today cannot be approved; expiry stored; reminder 60 days before (onboarding says so).
- Unverified pharmacy: can sell (own business) but cannot appear as verified in the network, cannot get doctor credit (`doc_partners` "New/unverified partners can't be enabled").
- Approval is idempotent; a second approve does nothing.
- Who decides: pharmacy/supplier → Support or Super Admin; doctor → curator/clinician.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `verification_requests` | id (VR-…), kind, subject_type, subject_id, name, reference, status (pending/approved/rejected), reason, submitted_at, decided_at, decided_by | index (status, kind) |
| `verification_documents` | request_id, file_id, label | files-uploads |
| `organizations.verified_at`, `licence_no`, `licence_expiry` | | |
| `doctors.verified`, `bmdc`, `degrees` | | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/verifications?status=pending&kind=` | — | list | admin |
| GET | `/api/v1/admin/verifications/{id}` | — | detail + doc URLs | admin |
| POST | `/api/v1/admin/verifications/{id}/decide` | `{ decision: approved\|rejected, reason }` | request | Support/Super/Curator (`adm_decideVerification`) |
| POST | `/api/v1/verifications` | `{ kind, reference, file_ids[] }` | request | tenant owner / doctor / supplier |

## 7. Backend responsibilities (not visible on screen)
- `VerificationService::decide()` in a transaction: request status + subject verified flag + audit; after commit `VerificationDecided` → SMS (platform-paid) + bell.
- `LicenceExpiryReminderJob` daily: 60 / 30 / 7 days before `licence_expiry` → SMS + bell to owner; expired → badge removed, admin queue entry.
- Document view is audited (who looked at whose licence).

## 8. Integrations with other modules
Onboarding (creates request), supplier settings (licence), doctor profile (BMDC), organizations (badge), community (verified doctor/pharmacy badge; doctor answers need badge), doctor partners & credit, network growth claims.

## 9. Edge cases
- Same licence number used by two organizations → flag as duplicate, block approval.
- Applicant uploads unreadable photo → reject with "ছবি অস্পষ্ট".
- Doctor's BMDC suspended later → admin revokes → listing removed, open bookings honoured or refunded (open question).

## 10. Open questions
- Automated DGDA / BMDC lookup available? (manual in prototype).
- Re-verification period (yearly?).

## 11. Prototype reference
`src/portals/admin/Verification.jsx`, `business.js` (`adm_verifications` VR-301…VR-306, VR-290; `adm_decideVerification`), `src/Onboarding.jsx` (licence fields), supplier `Settings.jsx` (reads `adm_verifications`).

## আপডেট ২০২৬-১১-১৫

- **কোর্স শিক্ষকের আবেদনও এখন এই একই সারিতে আসে** (শেখা → "কোর্স করান" থেকে, `lx_apps`)।
  - কার্ডে থাকে: ভূমিকা, PCB/BMDC নম্বর, কোর্সের বিষয়, দাম।
  - কাগজ: পরিচয়পত্র, নিবন্ধন নম্বর, নমুনা ক্লাস।
  - **অনুমোদন দিলে** (`lx_decideApp`): শিক্ষক SMS পান, আর অডিট লগে লেখা হয়। কোর্স প্রকাশের আগে আলাদা করে কনটেন্ট রিভিউ হবে।
  - **বাতিলের তৈরি কারণ:** নিবন্ধন যাচাই হয়নি, নমুনা ক্লাস দিন, বিষয়টা চিকিৎসা-নিরাপদ নয়, পরিচয়পত্র অস্পষ্ট।
- **সবচেয়ে পুরোনো আবেদন আগে দেখায়।** প্রতিটা কার্ডে লেখা থাকে "N দিন অপেক্ষায়"; ২ দিন বা তার বেশি হলে কার্ডের পাড় কমলা হয়।
