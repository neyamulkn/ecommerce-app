<?php

namespace App\Contracts;

use App\Models\User;

interface DashboardSummaryProvider
{
    public function dashboardSummary(User $user): array;
}
