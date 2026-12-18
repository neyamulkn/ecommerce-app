// Facility reviews — verified only; the facility can reply officially but never delete or edit.
import { useStore } from '../../mock/store';
import { Card, PageHeader } from '../../ui/kit';
import { ReviewList, ReviewSummary } from '../../ui/FacilityReviews';

export default function Reviews() {
    const st = useStore();
    const id = st.fc_current;
    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title="রিভিউ" en="Reviews" subtitle="শুধু যাঁরা সেবা নিয়েছেন তাঁরাই রিভিউ দিতে পারেন" />
            <Card className="p-4"><ReviewSummary facilityId={id} /></Card>
            <Card className="p-4"><ReviewList facilityId={id} canReply /></Card>
            <p className="text-center text-xs text-muted">রিভিউ মোছা যায় না, টাকা দিয়ে কেনাও যায় না। ভুয়া মনে হলে প্ল্যাটফর্মকে জানান — মডারেটর দেখবেন।</p>
        </div>
    );
}
