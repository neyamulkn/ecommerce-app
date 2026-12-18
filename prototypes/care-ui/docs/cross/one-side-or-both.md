# একা চালালেও চলে, দুজনে চালালে নিজে থেকে মেলে — the "one side or both" rule
Applies to every pair: pharmacy ↔ supplier, pharmacy ↔ pharmacy, pharmacy ↔ doctor, doctor ↔ patient, lab ↔ pharmacy.

## The rule
1. **One side on the app = full manual control.** Whoever uses NKPharmix alone can record everything the other side would have done: a pharmacy keeps a local supplier's ledger (name + phone only), buys from a market shop, writes payments; a supplier writes memos, dues and collections for shops not on the app. Nothing is blocked because the other side is missing.
2. **Both sides on the app = the other book fills itself.** One event, both books: goods received → supplier invoice; payment → supplier collection; return / claim → credit note; MR order → the shop's app; demand → supplier's running list. Numbers always match ("দুই খাতা মিলেছে").
3. **Anything the other side writes about you waits for your tap.** A supplier's collection or an MR's order changes nothing on the pharmacy side until "ঠিক আছে" (or "মেলেনি / বাতিল").
4. **Every one-side screen shows what they are missing, once, in plain words, with one button** — "অ্যাপে আসতে আমন্ত্রণ পাঠান — তখন অর্ডার, মেমো আর বাকি দুই পক্ষে নিজে থেকে মিলবে". Off-app shops also receive SMS memos with a link to see their own account: they experience the benefit before joining.
5. **The app remembers instead of the person.** Each portal opens on "আজকের কাজ": what to do today, in order, auto-ticked from data — no notebook, no list on paper, no memory.

## Where it is built (prototype)
| Pair | One side alone | Both on the app |
|---|---|---|
| Pharmacy ↔ supplier | local supplier ledger, market purchase (`stk_quickSource`), supplier memo + SMS (`sup_deliverOffApp`) | `supplierSync.js` shared book, MR order → `MrOrders`, demand running list (`network.js`) |
| Pharmacy ↔ pharmacy | redirect SMS, phone | P2P buy / credit / borrow (stock-network.md) |
| Pharmacy ↔ chamber doctor | off-app doctor kept by the shop (`ch_addLocalDoctor`): serial, fees, settlement, SMS to the doctor + invite (pharmacy/chamber.md) | same chamber day from both sides: doctor's “আজকের কাজ” / call-next / late / off = the shop's desk; settlement shows in the doctor's home |
| Doctor / patient / lab | patient without the app: phone serial + SMS + public live page `/q/:chamber` | consult room, care case, lab booking, app booking with the same engine |

Doctor portal work must follow this rule too (e.g. a doctor without the app still gets a printable Rx / SMS; with the app the pharmacy and patient receive it directly).

## Who invites whom — checked 2026-11-23 (owner: "app a na thakle aka ba 2 jone sob korte parbe, kisu manual … onno jon k invite")
| Pair | One side alone (manual) | Invite to the app |
|---|---|---|
| Pharmacy → supplier | local supplier ledger, market purchase | Suppliers → "অ্যাপে যুক্ত হতে আমন্ত্রণ পাঠান" (status আমন্ত্রণ পাঠানো) |
| Supplier → pharmacy | memo + SMS, MR field book (মাঠের খাতা) | Pharmacies / TakeOrder "অ্যাপে আসতে বলুন" (`sup_invitePharmacy`), field "মালিককে অ্যাপে আমন্ত্রণ" |
| Pharmacy → doctor | local chamber doctor (`ch_addLocalDoctor`) | Doctor network → "ডাক্তারকে আমন্ত্রণ" |
| Pharmacy → pharmacy | redirect SMS, phone | Settings → আমন্ত্রণ (`gr_inviteBusiness`) |
| Pharmacy → patient | bill, বাকি, refill by SMS / phone | receipt SMS link `care.app/r/…` |
| Doctor → patient | phone serial, Rx code SMS, follow-up SMS, public queue page | **Rx SMS now ends with `care.app/rx/<code>` "ওষুধের সময় মনে করাতে (ফ্রি)"** — the same phone signing up keeps the Rx + reminders (2026-11-23) |
| Patient → doctor / pharmacy not on the app | paper Rx photo → reminders, own medicines, "অন্য দোকান থেকে কিনেছি", order from an off-app shop (confirmed by phone) | no button on purpose — patients rarely invite shops; shops join through partners. The signal is automatic: orders to off-app shops (Admin / partner lead list, backend) |
| Patient → friend / family | — | InviteFriend (৳৫০ both after first booking) |

Rule kept: one invite door per screen, only where that side is missing; never a separate "invite" step in daily work — the daily SMS / receipt the other side already gets is the invite.
