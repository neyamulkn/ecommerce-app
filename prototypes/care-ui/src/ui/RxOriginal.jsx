// আসল প্রেসক্রিপশন — the doctor's own paper (same RxPaper + layout the doctor sees), opened from anywhere an Rx is shown
// in plain words (patient app, pharmacy). For: another doctor, a shop not on the app, print, family on WhatsApp, office.
// One component → a change to the doctor's layout shows the same everywhere. Owner 2026-11-23.
import { Printer, Share2 } from 'lucide-react';
import { useStore } from '../mock/store';
import { Button, Modal } from './kit';
import { RxPaper } from '../portals/doctor/common';
import { rxFullText } from '../mock/slices/doctor';

/** Medicine lookup across the catalogs (same order the doctor's pad uses). */
export const medLookup = (st) => (id) => (st.medicines || []).find((m) => m.id === id) || (st.adm_globalMedicines || []).find((m) => m.id === id) || (st.adm_customMeds || []).find((m) => m.id === id);

export function RxPaperOf({ rx }) {
    const st = useStore();
    const doctor = (st.doctors || []).find((d) => d.id === rx.doctorId);
    const patient = (st.patients || []).find((p) => p.id === rx.patientId);
    return <RxPaper rx={rx} layout={st.doc_layouts?.[rx.doctorId]} doctor={doctor} patient={patient} medOf={medLookup(st)} />;
}

export default function RxOriginal({ rx, open, onClose }) {
    const st = useStore();
    const { L } = st;
    if (!rx) return null;
    const doctor = (st.doctors || []).find((d) => d.id === rx.doctorId);
    const share = async () => {
        const text = rxFullText(rx, doctor);
        try {
            if (navigator.share) return await navigator.share({ title: `প্রেসক্রিপশন ${rx.code}`, text });
        } catch {
            return undefined;
        }
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
        return undefined;
    };
    return (
        <Modal
            open={open}
            onClose={onClose}
            closeOnOutside
            wide
            title={L('আসল প্রেসক্রিপশন', 'Original prescription')}
            subtitle={`${doctor?.name || L('ডাক্তার', 'Doctor')} · ${L('কোড', 'Code')} ${rx.code}`}
            footer={
                <div className="flex w-full flex-wrap justify-end gap-2">
                    <Button variant="outline" onClick={share}>
                        <Share2 className="h-4 w-4" /> {L('শেয়ার', 'Share')}
                    </Button>
                    <Button onClick={() => window.print()}>
                        <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                    </Button>
                </div>
            }
        >
            <RxPaperOf rx={rx} />
        </Modal>
    );
}
