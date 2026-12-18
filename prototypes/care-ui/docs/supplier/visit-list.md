# ভিজিটের তালিকা / Visit list
**Portal:** Supplier · **Menu:** ভিজিটের তালিকা (MR: bottom bar "ভিজিট") · **Route:** `/supplier/visits` · **Who:** owner, office, manager (any MR), MR (own) · **Plan:** free

## 1. What it does
দোকানে যাওয়ার আগেই MR জানেন কোন দোকানে কী লাগবে, আর কত টাকা তুলতে হবে। কাউন্টারে গিয়ে "আপনার কী লাগবে?" জিজ্ঞেস করার দরকার পড়ে না। শুধু মিলিয়ে নিয়ে অর্ডার করলেই হয়। কোনো কিছু নিজে থেকে অর্ডার হয় না, সব MR-এর ট্যাপে।

## 2. Screen (kept bare for non-tech MRs)
| Part | What |
|---|---|
| আজ / কাল | two chips only; MR picker only for owner / manager |
| One line | এলাকা · দোকান · ওষুধ · তুলবেন ৳ |
| One button on top | "Nটা দোকানকে আগে জানান — আজ/কাল আসছি" (every shop at once; app shop → order card, others → SMS) |
| Shop card | name, area, বাকি; WhatsApp icon (shop not on the app) + phone icon; medicines with a short coloured reason: **স্টক কম** · **চেয়েছে** · **নিয়মিত নেয়** |
| Card buttons (today only) | big "অর্ডার নিন" (lines filled, MR preset; saving also logs the visit) · small "অর্ডার নেই" (visit only) |
| Done shops | fold to one green line at the bottom |
| "রুট" drawer (owner / manager) | per MR, weekday → tap area chips; empty day = ছুটি |

## 2b. What the shop shares (pharmacy decides, once)
| Pharmacy chose | Mark on the card | What the list is built from |
|---|---|---|
| না | "স্টক দেখায় না — গতবারের হিসাবে" | past orders (habits) + what it asked |
| শুধু কমলে (default) | "কমলে জানায়" | + its low signals ("স্টক কম") |
| সবসময় | "স্টক দেখা যায়" | + days left ("২২ দিন চলবে", "শেষ হয়ে গেছে") + "N দিনে ফুরোবে" before the next visit |

The shop's offer card says which: "আপনার স্টক দেখে" / "গতবারের কেনা দেখে". The shop sees on its buy list when the supplier comes ("কাল আসছেন · আসেন সোম, বৃহস্পতি"). Tomorrow's shops get told at 7 pm by themselves (setting in "রুট"); the tomorrow tab shows that instead of a button.

## 2c. Never twice
A medicine already going on (the shop's list / a card / an order — whoever started it) leaves the list and shows as one grey line "আগেই চলছে: … — দোকানের তালিকায়, আপনাকেই পাঠাবে / আপনার প্রস্তাব, রাজির অপেক্ষায় / অর্ডারে / দোকান নিজে কিনছে". Backend §13.

## 3. Rules
- Lines come from: the shop's restock signal for me → its open request → buying habit (bought ≥2 times, the usual gap has passed). Only medicines in my catalog.
- After "আগে জানান" the card keeps exactly what was told.
- **One side off the app still works:** SMS / WhatsApp / phone call instead of the app card; the MR confirms by hand.

## 4. নমুনা ডেটা (demo seeds, `mock/slices/mrRoute.js`)
| Case | Where to see it |
|---|---|
| Shop on the app, stock low | Sohel → আজ → Shifa (Azithrocin, Napa Syrup "স্টক কম") |
| Habit, shop not on the app | Sohel → আজ → Popular (Napa 500 ~7 days, Seclo ~10) |
| Habit, other MR | Kamrul → আজ → Maa (Napa Extra ~6) |
| Tomorrow + SMS "কাল আসছি" | Sohel → কাল → Bismillah (Fexo ~8) |
| Nothing foreseen | Sohel → কাল → New Life ("গিয়ে জিজ্ঞেস করুন") |
| Not due yet | Lakeside Ceevit (~14 days, last 16 days ago → not shown until due) |
| Day off | Friday empty for both MRs |

## 5. Backend
Tables, list rule, API, jobs: [../backend/changes-2026-11-16.md](../backend/changes-2026-11-16.md) §12.

## 6. Prototype reference
`src/portals/supplier/MrDay.jsx`, `src/mock/slices/mrRoute.js` (`routeDay`, `habitsOf`, `sup_setRoute`, `mr_notify`), `TakeOrder.jsx` (`initialLines`, `by`, `onDone`), dashboard task `visits`.
