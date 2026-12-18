# কথা — pharmacy ↔ supplier chat (Trade chat)
> 2026-11-16: this chat is now the "সাপ্লায়ার" bucket of ONE inbox for every portal (built: `ui/Inbox.jsx`, 💬 in the top bar; the pharmacy reaches it at `/pharmacy/messages` too; first-contact chats from "সাপ্লায়ার খুঁজুন" move in on connect) — rules, who may message whom, cards, phases: [messaging-inbox.md](messaging-inbox.md).
**Portals:** Pharmacy (সাপ্লায়ার → detail → "কথা" tab; list badge "নতুন মেসেজ") · Supplier (menu "মেসেজ" `/supplier/messages`, `?o=<outlet>`; "কথা" links on order cards and the route sheet) · **Who:** pharmacy MGMT / purchase roles; supplier owner (all shops), MR (own territory — backend) · **MVP phase:** 2

## 1. What it does
Replaces "ফোন করে বলা + WhatsApp-এ তালিকার ছবি + পরে ঝগড়া" with one conversation per pharmacy–supplier pair:
- **Text, photo, voice.** Voice is kept as Bangla text (so a busy owner can read it). Quick replies per side (ফার্মেসি: কখন আসবে? · মাল পেয়েছি · রেট কত? · কাল সকালে পাঠান · MR-কে পাঠান; সাপ্লায়ার: আজ বিকেলে পৌঁছাবে · স্টকে নেই, কাল আসবে · অর্ডার নিয়েছি · বাকির টাকাটা দিয়েন · নতুন অফার আছে). "দেখেছে ✓" / "পাঠানো" / "SMS-এ গেছে".
- **The account inside the chat, never copied:** order (and MR order waiting for "ঠিক আছে"), dispatched, received, memo, money (pending / confirmed / disputed / cheque bounced) appear as cards read from the books (`pairEvents`) — tap → the page. The chat is the proof in any argument ("আপনি ১০ বক্স বলেছিলেন").
- **One running AI order draft for the whole conversation (no button on every message):** the supplier side shows ONE bar above the input — "AI অর্ডারের খসড়া · ৫টা ওষুধ — Napa 500 ৫ · Seclo 20 ৩ · Napa Extra ২ · Comet 500 ১ · Zimax 500 ?" — read from all of the pharmacy's messages since the last order (photo text, voice text, typed). Later messages win ("Napa ৬ করে দিন"), "X বাদ / লাগবে না" removes, a name without a number shows "?" (qty 1) with **"পরিমাণ জিজ্ঞেস করুন"** (sends "Zimax 500 — কয় বক্স লাগবে?"). Messages used get a small "খসড়ায় নেওয়া হয়েছে". **দেখে অর্ডার বানান** opens the normal "অর্ডার নিন" form prefilled (stock + rate, a note of what AI read and what is missing) → MR checks and sends → the shop taps ঠিক আছে → those messages show "✓ অর্ডার PO-…" and the next draft starts fresh. **এটা অর্ডার না** clears it. Ordinary chat without medicine names never shows anything. AI never sends an order by itself. Manual "এই দোকানের অর্ডার নিন" stays under the input.
- **Call / WhatsApp / SMS always one tap** (WhatsApp opens with a prefilled line). In-app is the main way; these are fallbacks.
- **Shop not on the app:** the supplier's message also goes as SMS with a reply link (no install needed) — the shop sees the value before joining.
- **আজকের কাজ:** pharmacy "সাপ্লায়ারের মেসেজ — উত্তর দিন"; supplier "দোকানের মেসেজ — উত্তর দিন" (shop names).

## 4. Business rules
- One thread per (pharmacy outlet, supplier); messages are business only — no medical advice here.
- Unread = other side's messages not seen; opening the thread marks them seen.
- Quiet hours 22:00–08:00: push silent except urgent (backend). No group chat, no video — phone call for that.
- Photos are compressed on the device (`shrinkImage`); voice notes ≤ 60 s, stored with the transcript (prototype keeps the transcript only; the mic is a demo sample).
- Retention 1 year; both sides can export the thread with the account statement.

## 6. API (proposed)
`GET /api/v1/trade-threads` (inbox with unread) · `GET /api/v1/trade-threads/{pair}/messages` (+ events from the ledger) · `POST …/messages` `{ text | photo | voice }` · `POST …/seen` · `POST /api/v1/trade-threads/{pair}/messages/{id}/order-draft` → `{ lines[] }` (vision/LLM reader; same output as `readList`). Realtime via WebSocket / push; off-app SMS via the SMS queue with a signed reply link.

## 11. Prototype reference
`src/mock/slices/tradeChat.js` (`pairKey`, `onAppPair`, `unreadOf`, `readList` (qtyMissing, drop), `draftFromThread(thread, catalog, cutAt)`, `pairEvents`, actions `tc_send`, `tc_markSeen`, `tc_linkOrder(key, msgIds, poId)` + `tc_cut`, `tc_clearDraft`; seed TC-5 "Fexo 120 লাগবে না, আর Zimax দিয়েন"; seeds: Rahman ↔ Shifa with a handwritten list photo + a voice note, ABC → Shifa text), `src/ui/TradeChat.jsx`, `portals/supplier/Messages.jsx`, `TakeOrder.jsx` (`initialLines`, `note`, `onDone`), pharmacy `Suppliers.jsx` "কথা" tab + list badge, both Dashboards (tasks). See `cross/one-side-or-both.md`.
