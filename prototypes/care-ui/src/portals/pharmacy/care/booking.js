// Shared doctor-booking helpers for the pharmacy (Care Desk BookingModal, ডাক্তার বুকিং list, সময় বদল / বাতিল).
// Days, time slots and serials come from the doctor's chamber settings: lib/booking.js + ui/WhenPicker.jsx.

import { Video, Headphones, FileText, Store } from 'lucide-react';

export { whenText } from '../../../lib/booking';

export const MODE = {
    video: { label: 'ভিডিও', icon: Video },
    audio: { label: 'শুধু অডিও', icon: Headphones },
    review: { label: 'কেস রিভিউ (লিখিত উত্তর)', icon: FileText },
    chamber: { label: 'আমাদের চেম্বারে', icon: Store },
};
