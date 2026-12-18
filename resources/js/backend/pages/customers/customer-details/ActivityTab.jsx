import ActivityTimeline from '@backend/components/timeline/ActivityTimeline';
import { TabsContent } from '@backend/components/ui/tabs';

export default function ActivityTab({ activities }) {
    return (
        <TabsContent value="activity" className="mt-0">
            <ActivityTimeline
                items={activities}
                title="Customer Activity"
                description="All customer-related activity in one place."
                emptyMessage="No customer activity has been recorded yet."
            />
        </TabsContent>
    );
}