# রোগীর ওষুধ — খাওয়া, কেনা, পরিবার: dynamic করার হস্তান্তর (2026-11-26)

এক জায়গায় সব: কোন পাতায় কী, কোন store action = কোন API, কোন নিয়ম কোন ফাংশনে (সার্ভারে হুবহু কপি করতে হবে), কোন state = কোন টেবিল, কোন job, কোন ডেমো অবস্থা seed করতে হবে, আর কী কী চালিয়ে দেখা হয়েছে। বিস্তারিত কেন / কীভাবে: [day-walkthrough-2026-11-26.md](day-walkthrough-2026-11-26.md) · দিনের ব্যাকএন্ড নোট: [../backend/changes-2026-11-26.md](../backend/changes-2026-11-26.md) §রো১–রো৬।

**API-র জায়গা:** যেখানে এক কাজে কয়েকটা store action লাগে, পাতা সেগুলো সরাসরি ডাকে না — `useCareApi()` (`CarePlan.jsx`) এর একটা ফাংশন ডাকে; API এলে শুধু ফাংশনের ভেতর বদলাবে।

**মূল নিয়ম (dynamic করার সময়):** পাতাগুলো শুধু store action ডাকে আর lib-এর pure ফাংশন দিয়ে দেখায়। API এলে action-এর ভেতরে HTTP call বসবে, আর lib-এর ফাংশন সার্ভারেও একই হিসাব করবে (একটা নিয়ম, দুই জায়গায় এক ফল)। নিচের "FE" লেখা জিনিসের endpoint লাগবে না।

---

## ১. পাতা → অংশ → কাজ

| পাতা / জায়গা | অংশ (ফাইল) | কী করে |
|---|---|---|
| হোম — ওপরের কার্ড | `portals/patient/Home.jsx` (`focus`, `late`, `DoneTop`) + `RunOutAsk`, `splitByRunOut` (`DoseTime.jsx`) | এখনকার / দেরির ডোজ; এক বড় "৩টাই খেয়েছি"; হিসাবে শেষ ওষুধে "আছে / শেষ"; "N টা খেয়েছেন লেখা হলো · বদলান"; সব শেষ হলে কালকের প্রথম ওষুধ + চাপলে লিস্ট |
| হোম — আজকের ওষুধ লিস্ট | `Home.jsx` (`#pt-today-doses`) | বেলা ধরে এক লাইন / ডোজ; চাপলে popup (খেয়েছি · পরে · বাদ · খাইনি · বাতিল · সময় বদলান · BP/সুগার) |
| ছবি | `ui/MedPack.jsx` `MedImage`, `MedPhotoEdit` | রোগীর নিজের ছবি → Admin master → ক্যাটাগরি → আঁকা প্যাক |
| সময় বদলানো | `DoseTime.jsx` `DoseTimeSheet` | চিপ (−৩০ / +৩০ / +১ ঘণ্টা, বেলার সময়), বেলার সব একসাথে, আগের সময়ে ফেরত |
| রুটিন একবার | `DoseTime.jsx` `RoutineAsk`; সেটিং-এ `Reminders.jsx` `RoutineCard` | খাওয়া-ঘুমের সময় → "খাবারের আগে/পরে" ডোজের সময় |
| কোর্স শুরু | `DoseTime.jsx` `RxStartAsk` (প্রেসক্রিপশনের drawer, রিমাইন্ডার ?rx=) | কেনার দিন থেকে; "এখনো কিনিনি" = রিমাইন্ডার বন্ধ |
| টিক ভুলে গেলে | `DoseTime.jsx` `CatchUpCard`, `AutoTakenCard`, `PastDoseSheet` | ৩ দিনের "খেয়েছিলেন?"; সেটিং "টিক না দিলে খেয়েছি ধরে নাও"; আগের দিনগুলো ৭ দিন বদলানো |
| রিমাইন্ডার (অ্যাপের ভেতরে) | `DoseTime.jsx` `DoseAlert` (`PatientLayout.jsx`) | খেয়েছি · ৩০ মি. পরে · বন্ধ (+ আছে/শেষ) — আসল অ্যাপে push notification |
| পরিবার আজ | `CarePlan.jsx` `FamilyToday`, `KhataLine` | প্রতিজনের এক লাইন, ৩ + "আরও N জন"; অর্ডার দিন; পৌঁছেছে?; নিজে থেকে?; খাতা শোধ |
| ওষুধ কেনার ব্যবস্থা | `CarePlan.jsx` `CarePlanRow`, `CarePlanSheet`, `BuySheet`, `PlanFields` | এলাকা, ফার্মেসি (লিস্টে নেই → যোগ), ঠিকানা, টাকা, জিজ্ঞেস করে / নিজে থেকে |
| নতুন রোগীর প্রথম হোম | `FirstDay.jsx` (Home.jsx-এ `firstDayOf` → আগে ফেরে), ওপরের নাম `PatientLayout.jsx` | প্রেসক্রিপশন না থাকা পর্যন্ত ৩টা কাজ (ছবি / কোড · পরিবার · রুটিন), টিক নিজে |
| বাদ পড়া পুরোনো ওষুধ | `CarePlan.jsx` `OldMedsCheck` | "নতুন প্রেসক্রিপশনে নেই — চলবে?" |
| ওষুধের হিসাব | `MedCourses.jsx` (`BuySheet`, `CarryFix`) | আবার কিনুন → BuySheet; "আগের থেকে ৫টা · বদলান" |
| রিমাইন্ডার পাতা | `Reminders.jsx` | আজকের সূচি (✎ → DoseTimeSheet), আগের দিনগুলো (চাপ → PastDoseSheet), সেটিং (রুটিন, ধরে নেওয়া, ওষুধ কেনা, খাতা) |
| ফার্মেসি — অনলাইন অর্ডার | `portals/pharmacy/OnlineOrders.jsx` | "রোগী: … (বাবা) · টাকা: …-এর খাতায় / অ্যাপে দিয়েছেন / নগদ · নিজে থেকে আসা অর্ডার"; খাতায় হলে paid 0 |
| ফার্মেসি — রিফিল আসছে | `portals/pharmacy/Customers.jsx` (`planSoon`) | অ্যাপে বেছে রাখা রোগী ৭ দিন আগে থেকে, "মাল তৈরি রাখুন" |

## ২. Store action → API

| Action (prototype) | Endpoint | নোট |
|---|---|---|
| `pat_logDose(key, status)` | `POST /patient/doses/{key}/answer` { status } | `late` = ডোজের দিনের পরে উত্তর (সার্ভার নিজে বসাবে) |
| `pat_logDoses(keys, status)` | `POST /patient/doses/bulk` { keys[], status } | এক transaction |
| `pat_undoDose(key)` | `DELETE /patient/doses/{key}` | |
| `pat_skipDose(key, reason)` | `POST /patient/doses/{key}/answer` { status: skipped, reason } | "ওষুধ শেষ — কেনা হয়নি" এখান থেকেই |
| `pat_setTimePrefs(map, drop)` | `PUT /patient/reminder-times` [{ medicine, day_part, time\|null }] | পুরোনো `rxId\|idx\|HH:MM` key বাদ (`drop`) |
| `pat_setRoutine(patch)` | `PUT /patient/members/{id}/routine` | `__routine` |
| `pat_setRxStart(rxId, day\|'notyet'\|null)` | `PUT /patient/prescriptions/{rx}/start` | |
| `pat_setAutoTaken(memberId, on)` | `PUT /patient/members/{id}/auto-taken` { on } | চালুর দিন থেকে |
| `pat_catchupSeen(memberId, day)` | `PUT /patient/members/{id}/catchup-seen` { until } | |
| `pat_setMedPhoto(key, photo\|'')` | `PUT/DELETE /patient/medicines/{medicine}/photo` | key = medicineId বা `name:<নাম>` |
| `pat_setCarePlan(pid, patch)` | `PUT /patient/members/{id}/care-plan` | merge |
| `pat_addShop({name, phone, area})` | `POST /patient/pharmacies` | network_pharmacies, connected 0 |
| `useCareApi().orderNow(memberId, plan, rows)` (BuySheet "অর্ডার দিন") | `POST /patient/care-orders` { patient_id, pharmacy_id, … } | **এক transaction**: plan সেভ + order + (bKash হলে) payment intent। prototype-এ ফাংশনের ভেতরে তিনটা store action — API এলে শুধু এই ফাংশনের ভেতর বদলাবে, পাতা নয় (`CarePlan.jsx`) |
| `ord_markReceived(id, by)` / `ord_notYet(id)` | `POST /orders/{id}/received` · `POST /orders/{id}/not-yet` | অ্যাপে নেই এমন ফার্মেসি |
| `useCareApi().payKhata(bill)` (ভেতরে `pat_payKhata` + অ্যাপের ফার্মেসিতে `receiveCustomerPayment`) | `POST /patient/khata/pay` { pharmacy_id, order_ids[], method } | **এক transaction**: payment + ফার্মেসির customer due কমানো (due_collections) |
| `pat_keepLine(key, latestRxId)` | `POST /patient/prescription-items/{id}/keep` { newer_prescription_id } | |
| `rx_stopLine(rxId, idx, 'patient')` | `POST /prescription-items/{id}/stop` { by } | আগের মতো |
| `pat_setCarry(key, base\|null)` | `PUT /patient/prescription-items/{id}/carry` { base_qty } | null = অ্যাপের হিসাব |
| `pat_snoozeRefill(key, days)` | `POST /patient/prescription-items/{id}/snooze` { days } | "আছে" = ৭ দিন |
| GET (পড়া) | `GET /patient/doses?date=` · `GET /patient/family/today` · `GET /patient/medicine-courses` · `GET /patient/khata` · `GET /patient/family/rx-check` · `GET /pharmacy/refills` | resource-এ নিচের হিসাবগুলো সার্ভারেই |

`pat_firstDayMark(accountId, step)` → `PUT /patient/first-day` { step } ("দরকার নেই") · প্রথম দিন পড়া: `GET /patient/home` → `first_day: { show, steps[] }`

FE (endpoint নয়): `justTook` লাইন, `closedOnce` (রিমাইন্ডার "বন্ধ" — এই session), `bigPic`, `doseSheet`, চিপের বাছাই, `pat_setMember`।

## ৩. নিয়ম — কোন ফাংশন (সার্ভারে হুবহু)

| নিয়ম | ফাংশন |
|---|---|
| ডোজের তালিকা, সময় (নিজের → রুটিন → ডাক্তারের), "ধরে নেওয়া" (চালু + ২ ঘণ্টা) | `dosesFor`, `routineTime`, `doseTimeKey` — `portals/patient/common.jsx` |
| ৭ দিনের হিসাব (খেয়েছেন / ধরে নেওয়া / খাননি / নিশ্চিত না) | `adherence` — `common.jsx` |
| একই ওষুধ দুই প্রেসক্রিপশনে (ডাক্তারের + কাগজের মিলিয়ে) → নতুনটাই | `usePatient` (`seenAll`) — `common.jsx`; `courseRows` (`superseded`) — `lib/medCourse.js` |
| কোর্স শুরু = কেনার দিন / রোগীর উত্তর / issue দিন | `usePatient` (startedAt, boughtAt), `rxStart`, `itemActiveOn` — `common.jsx` |
| কেনা, কত দিন চলবে, শেষ, অবস্থা | `courseRows`, `lineBuys` — `lib/medCourse.js` |
| আগের প্রেসক্রিপশনের বাকি → নতুনটায় (৫ + ১০ = ১৫) | `carryIn` — `lib/medCourse.js` |
| অ্যাপে বেছে রাখা ফার্মেসি = রিফিল রেকর্ড (via plan), ৭ দিন আগে | `courseRows` (planShop), `planSoon` — `lib/medCourse.js` |
| কেনার দরকার (শেষ হচ্ছে, পৌঁছানো অর্ডার নেই, প্যাকেটে নেই, "চলবে?" বাকি নেই) | `careDue`, `coveredBy`, `inPacket` — `lib/carePlan.js` |
| কত দিন বাকি (ঋণাত্মক নয়) | `careDaysLeft` — `lib/carePlan.js` |
| এক মাসের পরিমাণ, অর্ডার, আনুমানিক মোট | `careLines`, `careOrder` — `lib/carePlan.js` |
| প্ল্যানের ডিফল্ট (শেষ কেনার ফার্মেসি, ঠিকানা) | `planFor` — `lib/carePlan.js` |
| ফার্মেসির ক্রম (এলাকা → কয়টা ওষুধ আছে → দূরত্ব) | `shopsFor` + `matchPharmacies` (`common.jsx`) |
| নিজে থেকে অর্ডার কখন (নতুন প্রেসক্রিপশন এলে থামে) | `careAutoDue`, `hasNewRx` — `lib/carePlan.js` |
| অ্যাপে নেই এমন ফার্মেসি: ১ দিনে "পৌঁছেছে?", ৩ দিনে ধরে নেওয়া | `receiptAsk`, `acceptedAt` — `lib/carePlan.js` |
| খাতার হিসাব (২৫ তারিখ / আগের মাস = মাসের হিসাব) | `khataBills` — `lib/carePlan.js` |
| বাদ পড়া পুরোনো ওষুধ (একই ডাক্তার / অজানা, ৩০ দিন) | `oldLinesToAsk` — `lib/carePlan.js` |
| আজ শেষ হওয়ার কথা এমন ওষুধ ("আছে / শেষ") | `shouldBeOut` — `lib/carePlan.js`; UI ভাগ `splitByRunOut` — `DoseTime.jsx` |
| প্রথম দিন দেখাবে কি না, কোন কাজ হয়ে গেছে | `firstDayOf` — `lib/firstDay.js` (আসল নিয়ম: নিজের প্রেসক্রিপশন / কাগজ / নিজের ওষুধ নেই; ডেমো অংশ চিহ্নিত — API এলে বাদ) |
| মাসিক প্যাকেটের ওষুধ একবারই | `packetsOf`, `inPacket` (carePlan) + `courseRows` planShop |

## ৪. State → টেবিল

| prototype key | টেবিল / কলাম |
|---|---|
| `pat_doseLog[key] = { status, at, until, reason, late }` | `dose_logs` (+ `late`) — `assumed` লেখা হয় না, হিসাবে বের হয় |
| `pat_timePrefs['m\|pid\|med\|part']`, `__routine`, `__autoTaken` | `patient_reminder_times`, `patient_routines`, `patient_reminder_settings.auto_taken_since` |
| `pat_reminderPrefs.catchupSeen` | `patient_reminder_settings.catchup_seen_until` |
| `pat_rxStarts` | `prescription_patient_starts` |
| `pat_medPhotos` | `patient_medicine_photos` |
| `pat_carePlans` | `patient_care_plans` |
| `pat_rxKeep` | `prescription_item_keep` |
| `pat_carry` | `patient_course_carry` |
| `pat_refillSnooze` | (আগের মতো) refill snooze |
| `orders.careFor / payBy / auto / total / askAfter / receivedBy / khataPaidAt` | `orders.care_for_patient_id, pay_by, auto, total, ask_after, received_by, khata_paid_at` |
| `networkPharmacies[] (addedBy: 'patient')` | `network_pharmacies.added_by_user_id, connected = 0` |

## ৫. Job (নিজে চলা) — `ui/AutoRunner.jsx`-এ prototype

| Job | কখন | কী |
|---|---|---|
| `care:auto-orders` | প্রতি ঘণ্টা | `careAutoDue` → অর্ডার (auto=1), অভিভাবককে অ্যাপে খবর |
| `orders:assume-received` | প্রতি ঘণ্টা | `receiptAsk === 'assume'` → delivered, received_by = assumed |
| dose reminder push | প্রতি মিনিট | ডোজের সময় → push (খেয়েছি / ৩০ মি. / বন্ধ action) — সাধারণ ফোনে SMS ("1" = খেয়েছি) |
| refill notices | আগের মতো | via plan রোগী বাদ (অ্যাপ নিজে জিজ্ঞেস করে) |

## ৬. ডেমো অবস্থা — seed করা আছে (store v114, প্রতিটা `demo: true` / "নমুনা")

| # | অবস্থা | কোথায় দেখায় | seed |
|---|---|---|---|
| ১ | বাবার "ওষুধ কেনা": শিফা ফার্মেসি, জিজ্ঞেস করে, খাতায় | পরিবার পাতা / রিমাইন্ডার → সেটিং "ওষুধ কেনা" | `pat_carePlans.pt5` (`mock/slices/patient.js`) |
| ২ | খাতায় পৌঁছানো ২টা অর্ডার (আগের মাস + এ মাস) | হোম "পরিবার আজ": "শিফা ফার্মেসি — খাতা · ২টা অর্ডার · ৳১,৩৫০ · মাসের হিসাব" + "দুইবার ঠিকঠাক — নিজে থেকে?" | `ORD-482`, `ORD-484` (`mock/care.js`) |
| ৩ | Ayaan-এর ওষুধ আল-মদিনা ফার্মেসিতে (অ্যাপে নেই), দেড় দিন আগে ফোনে রাজি | হোম "পরিবার আজ": "ওষুধ বাসায় পৌঁছেছে?" | `ORD-485` |
| ৪ | বাবার Monas ১৪টা কেনা (১৫ দিন আগে) → হিসাবে শেষ | বাবার রাত ১০টার ওষুধে "শেষ হওয়ার কথা — আছে?" | `pat_purchases PP-1` |
| ৫ | Maxpro — একই ডাক্তারের আগের প্রেসক্রিপশনে ৬০ দিন, নতুনটায় নেই | হোম "নতুন প্রেসক্রিপশনে নেই — চলবে?" | `RX-26-1PB6M3` item 3 (৬০ দিন, ৪২টা কেনা) |
| ৬ | Nasrin-এর আগের Seclo (৪০টা, ২০ দিন আগে) → নতুনটায় ৪টা যোগ | Nasrin-এর প্রেসক্রিপশন → ওষুধের হিসাব "আগের থেকে ৪টা · বদলান" | `RX-26-2SC4L1` (`mock/care.js`) |
| ৭ | Maxpro ৫ দিনে শেষ, বাবা অ্যাপে শিফা বেছেছেন | ফার্মেসি → কাস্টমার → রিফিল আসছে: "অ্যাপে আপনাকে বেছে রেখেছেন · মাল তৈরি রাখুন" | ১ + ৫ মিলিয়ে |

ফোনে দেখা (v114 নতুন করে লোড): ৭টাই দেখায়। Laravel seeder-এ একই সারি (orders, prescriptions, patient_care_plans, patient_purchases) — তারিখ আজ থেকে পিছিয়ে (relative)।

## ৭. যা চালিয়ে দেখা হয়েছে (ফোন, 375px) — dynamic হলে একই টেস্ট

রুটিন (নাস্তা ৯টা → Seclo ৭:৩০ থেকে ৮:৩০) · নিজের সময় নতুন প্রেসক্রিপশনেও (৭:০০) · "এখনো কিনিনি" → রিমাইন্ডার বন্ধ · কেনার দিন থেকে কোর্স · বেলার সব একসাথে (+১ ঘণ্টা) · ধরে নেওয়া + আগের দিন বদলানো · ৩ দিনের "খেয়েছিলেন?" · রিমাইন্ডারে খেয়েছি / পরে / বন্ধ · ছবি (Admin → নিজের) · ফার্মেসি বাছাই (এলাকা আগে) ও যোগ · খাতায় অর্ডার → পৌঁছানো → খাতা শোধ · দুইবার পরে "নিজে থেকে?" → অটো অর্ডার · পৌঁছেছে? / এখনো না / ৩ দিনে ধরে নেওয়া / ফেরত · প্যাকেটের ওষুধ অর্ডার হয় না · ফার্মেসির রিফিল লিস্টে ৭ দিন আগে · "চলবে?" (একই ডাক্তার, অন্য ডাক্তার নয়) → বন্ধ · ৫ + ১০ = ১৫ (রোগী ৩ বললে ১৩) · এক বড় বাটন + আছে / শেষ → কেনা · "বদলান" লাইন।

চালিয়ে দেখা হয়নি: রিমাইন্ডার পপআপের "আছে / শেষ" (হোমের একই অংশ), অ্যাপে থাকা ফার্মেসির খাতা শোধে বাকি আদায়।
