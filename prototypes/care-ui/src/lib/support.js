// Our own support contact — one place for the public site and every portal's "সাহায্য" button.
// Real build: read from a public settings endpoint (GET /public/site → whatsapp, support_phone, support_hours).

/** Support WhatsApp (owner, 2026-11-17). `whatsapp` = how it is shown, `whatsappIntl` = for wa.me links. */
export const SUPPORT = {
    whatsapp: '০১৭২৩-৮২৬৩৪০',
    whatsappIntl: '8801723826340',
    // calls go to the same support line for now (owner 2026-11-18: real demo data, change later in one place)
    phone: '০১৭২৩-৮২৬৩৪০',
    phoneTel: 'tel:+8801723826340',
    hours: 'সকাল ৯টা – রাত ১০টা, প্রতিদিন',
};

/** wa.me link that opens our WhatsApp chat, optionally with a first message already written (the person can edit it). */
export const supportWhatsApp = (text = '') => `https://wa.me/${SUPPORT.whatsappIntl}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

/** Print plain text (a letter, a note) on its own page — the text is set as text, never as HTML. */
export function printText(title, text) {
    const w = window.open('', '_blank', 'width=720,height=900');
    if (!w) return false;
    w.document.title = title;
    const pre = w.document.createElement('pre');
    pre.style.cssText = 'font: 15px/1.7 "Noto Sans Bengali", "Hind Siliguri", sans-serif; white-space: pre-wrap; margin: 40px;';
    pre.textContent = text;
    w.document.body.appendChild(pre);
    w.focus();
    w.print();
    return true;
}
