<?php

namespace Modules\CRM\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;

class CrmFollowUpBulkActionService
{
    public function __construct(
        private readonly CrmRecordAccessService $access,
        private readonly CrmFollowUpStatusService $statuses,
        private readonly CrmFollowUpAssignmentNotificationService $assignments,
    ) {}

    public function handle(array $payload, User $user): array
    {
        return DB::transaction(function () use ($payload, $user): array {
            $ids = array_values(array_unique($payload['selection']['ids']));
            $query = CrmFollowUp::query()->whereKey($ids);
            $this->access->scopeToVisibleRecords($query, 'follow-ups', $user);
            $followUps = $query->with('related')->lockForUpdate()->get();
            $processed = 0;
            $unchanged = 0;

            foreach ($followUps as $followUp) {
                $this->access->authorizeRecordAccess('follow-ups', $followUp, $user);

                if ($payload['action'] === 'delete') {
                    $followUp->delete();
                    $processed++;

                    continue;
                }

                if ($this->statuses->isFinal($followUp->status) || ! empty($followUp->metadata['next_follow_up_id'])) {
                    continue;
                }

                $staffId = (int) $payload['values']['assigned_to'];

                if ((int) $followUp->assigned_to === $staffId) {
                    $unchanged++;

                    continue;
                }

                $followUp->forceFill([
                    'assigned_to' => $staffId,
                    'updated_by' => $user->id,
                    'reminder_sent_at' => null,
                ])->save();
                $processed++;

                $related = $followUp->related;

                if ($related instanceof CrmLead || $related instanceof CrmCustomer) {
                    $assignmentKey = 'crm:follow-up:'.$followUp->id.':assigned:'.$staffId.':'.Str::uuid();
                    DB::afterCommit(fn () => $this->assignments->send($followUp, $related, $staffId, $user->id, $assignmentKey));
                }
            }

            return [
                'action' => $payload['action'],
                'requested_count' => count($ids),
                'processed_count' => $processed,
                'unchanged_count' => $unchanged,
                'skipped_count' => count($ids) - $processed - $unchanged,
            ];
        });
    }
}
