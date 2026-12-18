<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\AccountsDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AccountsDashboardController extends Controller
{
    public function __construct(private readonly AccountsDashboardService $dashboard) {}

    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'months' => ['nullable', 'integer', Rule::in([6, 12])],
            'refresh' => ['nullable', 'boolean'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Accounts dashboard loaded successfully.',
            'data' => $this->dashboard->data(
                (int) ($filters['months'] ?? 6),
                $request->boolean('refresh'),
            ),
        ]);
    }
}
