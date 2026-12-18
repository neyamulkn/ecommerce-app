<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\LocationPlaceRequest;
use App\Http\Requests\Admin\LocationRequest;
use App\Http\Resources\Admin\Location\LocationResource;
use App\Models\Location;
use App\Services\LocationService;
use App\Services\PlaceLookupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LocationController extends Controller
{
    public function __construct(private readonly LocationService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'parent_id' => ['nullable', 'integer', 'exists:locations,id'],
            'root_only' => ['nullable'],
            'type' => ['nullable', 'string', Rule::in(Location::TYPES)],
            'status' => ['nullable'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $filters['root_only'] = $request->boolean('root_only');
        if ($request->has('status')) {
            $filters['status'] = $request->boolean('status');
        }

        $locations = $this->service->paginate($filters);

        return response()->json([
            'success' => true,
            'message' => 'Locations loaded successfully.',
            'data' => LocationResource::collection($locations->items()),
            'meta' => [
                'current_page' => $locations->currentPage(),
                'last_page' => $locations->lastPage(),
                'per_page' => $locations->perPage(),
                'total' => $locations->total(),
                'from' => $locations->firstItem(),
                'to' => $locations->lastItem(),
            ],
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'parent_id' => ['nullable', 'integer', 'exists:locations,id'],
            'type' => ['nullable', 'string', Rule::in(Location::TYPES)],
            'types' => ['nullable', 'array', 'max:4'],
            'types.*' => ['string', Rule::in(Location::TYPES)],
            'limit' => ['nullable', 'integer', 'min:1', 'max:200'],
            'include_id' => ['nullable', 'integer', 'exists:locations,id'],
            'exclude_id' => ['nullable', 'integer', 'exists:locations,id'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Location options loaded successfully.',
            'data' => [
                'locations' => LocationResource::collection($this->service->options($filters)),
            ],
        ]);
    }

    public function countryOptions(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:200'],
            'selected_id' => ['nullable', 'integer'],
            'selected_name' => ['nullable', 'string', 'max:255'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Country options loaded successfully.',
            'data' => $this->service->countryOptions($filters),
        ]);
    }

    public function locationSelectOptions(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'type' => ['nullable', 'string', Rule::in(Location::TYPES)],
            'parent_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:255'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:200'],
            'selected_id' => ['nullable', 'integer'],
            'selected_name' => ['nullable', 'string', 'max:255'],
            'selected_country_code' => ['nullable', 'string', 'max:10'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Location select options loaded successfully.',
            'data' => $this->service->locationSelectOptions($filters),
        ]);
    }

    public function store(LocationRequest $request): JsonResponse
    {
        $data = $request->validated();

        $location = $this->service->create($data);

        return response()->json([
            'success' => true,
            'message' => 'Location created successfully.',
            'data' => new LocationResource($location),
        ], 201);
    }

    public function placeSearch(LocationPlaceRequest $request, PlaceLookupService $places): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Places loaded successfully.',
            'data' => ['places' => $places->search($request->validated('search'))],
        ]);
    }

    public function storePlace(LocationPlaceRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Location saved successfully.',
            'data' => new LocationResource($this->service->createFromPlace($request->validated())),
        ], 201);
    }

    public function show(Location $location): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Location loaded successfully.',
            'data' => new LocationResource($location->load(['parent.parent.parent'])->loadCount(['children'])),
        ]);
    }

    public function update(LocationRequest $request, Location $location): JsonResponse
    {
        $data = $request->validated();

        $location = $this->service->update($location, $data);

        return response()->json([
            'success' => true,
            'message' => 'Location updated successfully.',
            'data' => new LocationResource($location),
        ]);
    }

    public function destroy(Request $request, Location $location): JsonResponse
    {
        $this->authorizeSharedModuleAction($request, 'delete');

        $this->service->delete($location);

        return response()->json([
            'success' => true,
            'message' => 'Location deleted successfully.',
            'data' => null,
        ]);
    }

    private function authorizeSharedModuleAction(Request $request, string $action): void
    {
        $user = $request->user();
        $permission = "locations-{$action}";
        $moduleSlug = str_replace('_', '-', trim((string) $request->query('module')));

        abort_unless(
            $user && (
                $user->hasPermission($permission)
                || ($moduleSlug !== '' && $user->hasPermission("{$moduleSlug}-{$permission}"))
            ),
            403
        );
    }

}
