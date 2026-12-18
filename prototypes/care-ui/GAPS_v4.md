# GAPS v4 — Health Community: what chat 16 (latest answer) asked for, plus real-life BD needs

Source: `C:\Users\neyam\Downloads\fermecy_analysis\fermecy_chat16_full_v2.txt` (last ASSISTANT answer = community menus + 10 unique features).
Read `AGENT_BRIEF.md` and `GAPS_v3.md` (section C2) first for conventions. Prototype only — static data, React 19 + Tailwind 4, mobile-first (375px), Bangla-first plain words, big tap targets (min 44px), app feel (bottom sheets, not modals).

## Decisions already made (do not re-open)
- Bottom nav stays 5 tabs: ফিড · প্রশ্নোত্তর · খুঁজুন · গ্রুপ · আমি. No 13-item menu. Explore/Trending = a feed tab. Saved/My activity = inside "আমি". Polls/Journey = new post types, not menus.
- No open DMs (spam, fake doctors, medicine selling). Private messages exist ONLY inside a Care Circle. Doctor talk → paid consult link.
- Community owns posts/comments/Q&A/recommend. Stock, orders, appointments, doctor profiles stay in their own slices — read them, never copy.
- Recommend count ≠ star rating ≠ verified visit — keep separate.
- Personal health data: anonymous option, consent text, never show exact location (area only).

## Agent P — posts & engagement (owns: community/lib.js, Composer.jsx, Feed.jsx, PostDetail.jsx, Me.jsx, ui.jsx, mock/slices/community.js)
1. New post types in POST_TYPES with their own fields in Composer and their own card/detail UI:
   - `poll` — question + 2–5 options, ends in N days, one vote per member, results bar after voting, "ফলাফল সবার জন্য / শুধু ভোটের পরে".
   - `journey` — Health Journey, 5 steps (শুরুর সমস্যা → কোন ডাক্তার দেখালেন → চিকিৎসার অভিজ্ঞতা → পরে কী বদলাল → অন্যদের জন্য পরামর্শ); author can add a later update step; disclaimer "ব্যক্তিগত অভিজ্ঞতা, চিকিৎসার প্রমাণ নয়"; medicine names shown but dose hidden.
   - `need_support` — "সাহায্য দরকার" (মানসিক/আর্থিক/পরামর্শ), anonymous by default, shows helplines.
   - `fake_med` — "নকল/ভেজাল ওষুধ রিপোর্ট": medicine, batch no, pharmacy area, photo placeholder. Never names the pharmacy publicly until admin verifies. 3+ reports of same medicine+batch → auto-create a pending area alert (com_submitAlert) for admin review.
   - Existing `med_avail` gets structured fields if missing: strength, form, qty, area, needed by.
2. Anonymous posting toggle for question / experience / journey / need_support ("নাম গোপন রাখুন" — admin can still see who).
3. Voice post (demo): mic button in Composer records fake 0:12 clip, shows waveform + "লেখায় রূপান্তর" which fills sample Bangla text.
4. Follow: follow a post (get reply notifications), a person, a topic/condition. Feed tabs: আপনার জন্য · ফলো · আমার এলাকা · ট্রেন্ডিং · নতুন. Trending = most helpful+replies in last 7 days.
5. Q&A: follow-up question under an answer; answer author can "আপডেট" an answer (shows "আপডেট করা হয়েছে" + date); "এই প্রশ্নটা কি আগে হয়েছে?" duplicate hint already exists — keep it.
6. Me page: tabs আমার পোস্ট · উত্তর · Saved · ফলো করছি · অবদান (contribution counts: helpful answers, recommends, reports that were correct, blood help) + privacy settings (show name / area only / anonymous default).
7. Bump nothing in store KEY — the integrator does that.

## Agent Q — new spaces & admin (owns: NEW files community/Circle.jsx, community/Demand.jsx, community/Safety.jsx, slices/communityPlus.js (`cp_` keys), community/routes.jsx, community/Layout.jsx, community/Help.jsx, admin/CommunityModeration.jsx, NEW admin/CommunityPulse.jsx, admin routes/menu files)
1. Care Circle (`/community/circles`, `/community/circles/:id`): private family/caregiver group (max 10), invite by phone, roles (রোগী / দেখাশোনাকারী / পরিবার), private chat thread, shared to-do (ওষুধ কেনা, ডাক্তার দেখানো), "ডাক্তারকে কী জিজ্ঞেস করবো" list, patient consent switch to share Rx/appointments from patient slice (read-only links).
2. Local Health Demand (`/community/demand`): area-level (never person-level) view — most searched medicines not found, doctor specialties people ask for, active alerts — as simple ranked bars per area (Mirpur, Pallabi, Uttara…). Pharmacy view (`?as=ph`) shows "আপনার এলাকায় যা খোঁজা হচ্ছে কিন্তু আপনার স্টকে নেই" with a link to /pharmacy/purchase. Use existing com_posts med_avail + requests from the shared slices.
3. Safety centre (`/community/safety`): fake-medicine reports list (status: যাচাই হচ্ছে / নিশ্চিত / ভুল রিপোর্ট), how to check a real medicine (DGDA verify SMS demo), emergency numbers (999, health helpline 16263, mental health 09612-119911 demo-labelled).
4. Layout: add the new spaces to the side/help links (Care Circle, এলাকার চাহিদা, নিরাপত্তা) — bottom nav stays 5 tabs.
5. Admin (non-tech friendly):
   - CommunityModeration: one simple queue with big buttons (ঠিক আছে / লুকান / সংশোধন যোগ / সতর্ক করুন / নিষিদ্ধ), filter chips, and a Rules card: auto-hide after N reports, new-member first 3 posts need approval, blocked words list (medicine selling, "ক্যাশ অন ডেলিভারি", phone-number spam), doctor-claim needs verified badge. Fake-med reports queue with "নিশ্চিত → এলাকার সতর্কতা পাঠান".
   - CommunityPulse (`/admin/community/pulse`): trending conditions, area demand, unanswered questions count, average first-answer time, active members, reports per day — anonymous aggregates only; consent note.
Agent Q reads com_* state via useStore but writes only cp_* (plus calling existing com_ actions like com_submitAlert / com_moderate).

## Both
- Register new slices in `src/mock/slices/index.js` only if you created one (Q: communityPlus). Seed realistic BD demo data.
- Every new page gets a HELP entry? No — help.js is owned by the integrator; put a 1-line plain-Bangla explainer at the top of each new page instead.
- Verify: `npx vite build --outDir node_modules/.tmp-build-<P|Q> --emptyOutDir` must pass. Do NOT git add anything. Do not touch files you don't own; if you need a change there, report it.
- Final report: files changed, what to test, anything left for the integrator.
