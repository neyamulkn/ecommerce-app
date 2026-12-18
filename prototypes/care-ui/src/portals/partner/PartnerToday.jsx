// আজ (partner) — the shared day page (ui/DayPage.jsx) with the field partner's own rows (partnerDay.js).

import { useStore } from '../../mock/store';
import DayPage from '../../ui/DayPage';
import { partnerComing, partnerDone } from './partnerDay';

export default function PartnerToday() {
    const st = useStore();
    return <DayPage done={(key) => partnerDone(st, key)} coming={(key) => partnerComing(st, key)} emptyComing="এই দিনে কোনো ভিজিট রাখা নেই" />;
}
