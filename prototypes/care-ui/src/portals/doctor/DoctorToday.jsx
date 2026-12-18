// আজ (doctor) — the shared day page (ui/DayPage.jsx) with the doctor's own rows (doctorDay.js).

import { useStore } from '../../mock/store';
import DayPage from '../../ui/DayPage';
import { useDoc } from './lib';
import { doctorComing, doctorDone } from './doctorDay';

export default function DoctorToday() {
    const st = useStore();
    const { me } = useDoc();
    return <DayPage done={(key) => doctorDone(st, me, key)} coming={(key) => doctorComing(st, me, key)} emptyComing={st.L('এই দিনে চেম্বার বা সিরিয়াল নেই', 'No chamber or bookings on this day')} />;
}
