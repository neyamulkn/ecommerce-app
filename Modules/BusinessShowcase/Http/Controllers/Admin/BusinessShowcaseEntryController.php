<?php

namespace Modules\BusinessShowcase\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseEntryRequest;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseEntryResource;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;
use Modules\BusinessShowcase\Services\BusinessShowcaseEntryService;

class BusinessShowcaseEntryController extends Controller
{
    public function __construct(private readonly BusinessShowcaseEntryService $entryService) {}

    public function index(Request $request): JsonResponse
    {
        $entryType = (string) $request->route('entryType');
        $this->assertType($entryType);
        $entries = $this->entryService->paginate($entryType, $request->all());

        return response()->json([
            'success' => true,
            'message' => Str::of($entryType)->headline().' loaded successfully.',
            'data' => BusinessShowcaseEntryResource::collection($entries->items()),
            'meta' => [
                'current_page' => $entries->currentPage(),
                'last_page' => $entries->lastPage(),
                'per_page' => $entries->perPage(),
                'total' => $entries->total(),
                'from' => $entries->firstItem(),
                'to' => $entries->lastItem(),
            ],
        ]);
    }

    public function store(BusinessShowcaseEntryRequest $request): JsonResponse
    {
        $entryType = (string) $request->route('entryType');

        return response()->json([
            'success' => true,
            'message' => Str::of($entryType)->singular()->headline().' created successfully.',
            'data' => new BusinessShowcaseEntryResource(
                $this->entryService->create($entryType, $request->validated())
            ),
        ], 201);
    }

    public function show(BusinessShowcaseEntry $businessShowcaseEntry): JsonResponse
    {
        $entryType = (string) request()->route('entryType');
        $this->assertEntryType($entryType, $businessShowcaseEntry);

        return response()->json([
            'success' => true,
            'message' => Str::of($entryType)->singular()->headline().' loaded successfully.',
            'data' => new BusinessShowcaseEntryResource($businessShowcaseEntry->load('gallery')),
        ]);
    }

    public function update(
        BusinessShowcaseEntryRequest $request,
        BusinessShowcaseEntry $businessShowcaseEntry
    ): JsonResponse {
        $entryType = (string) $request->route('entryType');
        $this->assertEntryType($entryType, $businessShowcaseEntry);

        return response()->json([
            'success' => true,
            'message' => Str::of($entryType)->singular()->headline().' updated successfully.',
            'data' => new BusinessShowcaseEntryResource(
                $this->entryService->update($businessShowcaseEntry, $request->validated())
            ),
        ]);
    }

    public function destroy(BusinessShowcaseEntry $businessShowcaseEntry): JsonResponse
    {
        $entryType = (string) request()->route('entryType');
        $this->assertEntryType($entryType, $businessShowcaseEntry);
        $this->entryService->delete($businessShowcaseEntry);

        return response()->json([
            'success' => true,
            'message' => Str::of($entryType)->singular()->headline().' deleted successfully.',
            'data' => null,
        ]);
    }

    public function status(
        Request $request,
        BusinessShowcaseEntry $businessShowcaseEntry
    ): JsonResponse {
        $entryType = (string) $request->route('entryType');
        $this->assertEntryType($entryType, $businessShowcaseEntry);
        $validated = $request->validate([
            'status' => ['required', Rule::in(['draft', 'published', 'archived'])],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Status updated successfully.',
            'data' => new BusinessShowcaseEntryResource(
                $this->entryService->updateStatus($businessShowcaseEntry, $validated['status'])
            ),
        ]);
    }

    private function assertType(string $entryType): void
    {
        abort_unless(in_array($entryType, BusinessShowcaseEntry::TYPES, true), 404);
    }

    private function assertEntryType(string $entryType, BusinessShowcaseEntry $entry): void
    {
        $this->assertType($entryType);
        abort_unless($entry->entry_type === $entryType, 404);
    }
}
