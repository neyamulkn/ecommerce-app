// "কে দেয়" in words — the same line on the medicine page and in the supplier search (mock/slices/orderDeal supplyReason).

import { fmtDate, lx, taka, unitName, getFormatLang } from '../../lib/format';

export function supplyText(why) {
    if (!why) return '';
    if (why.kind === 'list') return lx(`ওর লিস্টে আছে · দর ${taka(why.rate)}/${unitName(why.unit, 'bn')}`, `On their list · ${taka(why.rate)}/${unitName(why.unit, getFormatLang())}`);
    if (why.kind === 'out') return lx('ওর লিস্টে আছে, কিন্তু এখন নেই', 'On their list — out right now');
    if (why.kind === 'company') return lx(`${why.company}-এর ওষুধ দেয়`, `Carries ${why.company}`);
    return lx(`আগে কেনা হয়েছে · শেষ ${fmtDate(why.at)}`, `Bought before · last ${fmtDate(why.at)}`);
}
