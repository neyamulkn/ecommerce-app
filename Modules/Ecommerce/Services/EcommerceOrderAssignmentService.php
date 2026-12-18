<?php

namespace Modules\Ecommerce\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceOrderAssignmentService
{
    public function __construct(
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
    ) {}

    public function assign(EcommerceOrder $order, ?int $staffId, ?int $assignedBy): EcommerceOrder
    {
        $oldStaffId = $order->assigned_to;
        if ($oldStaffId === $staffId) {
            return $order->loadMissing('assignedStaff');
        }

        $staff = $staffId ? User::query()->findOrFail($staffId) : null;

        DB::transaction(function () use ($order, $staffId, $oldStaffId, $assignedBy, $staff): void {
            $order->update(['assigned_to' => $staffId]);
            $this->activities->staffAssigned(
                $order,
                $oldStaffId,
                $staffId,
                $assignedBy,
                $staff?->name ?: 'Unassigned',
            );
        });

        if ($staff) {
            $this->notifier->staffAssigned($order, $staff, $assignedBy);
        }

        return $order->refresh()->load('assignedStaff:id,name,email,phone');
    }
}
