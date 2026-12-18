// The ONLY place that "reads" a shop's order photo or WhatsApp voice note for the supplier ("অর্ডার নিন" → PasteOrder).
// Both just turn the photo / sound into TEXT; the text then goes through the same parser as a pasted message
// (pharmacy/auto/voice.js parseSpoken) — so photo, voice note, typed message and phone call all end in one review list.
// Making it real = replace the two functions below with one API call each; the screen stays as it is.
//
// Future API:
//   POST /api/v1/supplier/orders/read-photo  (multipart: image)  → { text, lines_raw: [string] }   vision OCR, handwriting
//   POST /api/v1/supplier/orders/read-voice  (multipart: audio — WhatsApp .opus / .ogg / .m4a) → { text, secs }   bn-BD STT
//   Both: one AI read = 'ai:trade_chat' (lib/usage.js, free a few a day on the starter plan — lib/allowance.js);
//   keep the file 30 days (private) for "AI ভুল পড়েছে" complaints; never guess a medicine — the parser + review decide.
//
// Prototype: a fixed, realistic sample (the real photo / sound is shown and playable, not read).

import { meter } from '../../lib/usage';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ACC = 'sup:rahman';

/** Photo of a handwritten list / khata page → text, one medicine per line (as written, misspellings and all). */
export async function readListPhoto() {
    meter(ACC, 'ai:trade_chat');
    await wait(1200);
    return { text: 'Napa 500 - 5 bx\nSeclo 20 - ৩\nFexo 120 — 2 box\nMonas 10 - 2 bx', demo: true };
}

/** WhatsApp voice note → what the shop said (Bangla, the way people talk). */
export async function readVoiceNote() {
    meter(ACC, 'ai:trade_chat');
    await wait(1400);
    return { text: 'রহমান ভাই, কাল সকালে নাপা এক্সট্রা দুই বক্স আর কমেট ৫০০ এক বক্স দিয়েন, আর সেকলো তিন বক্স।', demo: true };
}
