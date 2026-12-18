<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Attribute\StoreAttributeOptionRequest;
use App\Http\Requests\Admin\Attribute\StoreAttributeRequest;
use App\Http\Requests\Admin\Attribute\UpdateAttributeOptionRequest;
use App\Http\Requests\Admin\Attribute\UpdateAttributeRequest;
use App\Http\Resources\Admin\Attribute\AttributeOptionResource;
use App\Http\Resources\Admin\Attribute\AttributeResource;
use App\Models\Attribute;
use App\Models\AttributeOption;
use App\Services\AttributeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttributeController extends Controller
{
    public function __construct(private readonly AttributeService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'module_key'       => ['required', 'string'],
            'is_feature'      => ['nullable', 'boolean'],
            'include_options' => ['nullable', 'boolean'],
            'search'          => ['nullable', 'string', 'max:255'],
            'status'          => ['nullable', 'boolean'],
        ]);

        $attributes = $this->service->listFlat(
            $request->module_key,
            $request->has('is_feature') ? $request->boolean('is_feature') : null,
            $request->boolean('include_options'),
            [
                'search' => $request->input('search'),
                'status' => $request->has('status') ? $request->boolean('status') : null,
            ]
        );

        return response()->json([
            'success' => true,
            'data'    => AttributeResource::collection($attributes),
        ]);
    }

    public function store(StoreAttributeRequest $request): JsonResponse
    {
        $data = $request->validated();

        $this->authorizeSharedAction(
            $request,
            (bool) ($data['is_feature'] ?? false) ? 'features' : 'attributes',
            (string) ($data['module_key'] ?? ''),
            'add'
        );

        $attribute = $this->service->create($data);

        return response()->json([
            'success' => true,
            'message' => 'Attribute created.',
            'data'    => new AttributeResource($attribute),
        ], 201);
    }

    public function show(Attribute $attribute): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => new AttributeResource($attribute->loadCount('options')->load('options')),
        ]);
    }

    public function update(UpdateAttributeRequest $request, Attribute $attribute): JsonResponse
    {
        $data = $request->validated();

        $this->authorizeSharedAction(
            $request,
            ($attribute->is_feature || (bool) ($data['is_feature'] ?? false)) ? 'features' : 'attributes',
            (string) ($data['module_key'] ?? $attribute->module_key),
            'edit'
        );

        $attribute = $this->service->update($attribute, $data);

        return response()->json([
            'success' => true,
            'message' => 'Attribute updated.',
            'data'    => new AttributeResource($attribute),
        ]);
    }

    public function destroy(Attribute $attribute): JsonResponse
    {
        $this->authorizeSharedAction(
            request(),
            $attribute->is_feature ? 'features' : 'attributes',
            $attribute->module_key,
            'delete'
        );

        $this->service->delete($attribute);

        return response()->json(['success' => true, 'message' => 'Attribute deleted.', 'data' => null]);
    }

    public function storeOption(StoreAttributeOptionRequest $request, Attribute $attribute): JsonResponse
    {
        $this->authorizeSharedAction(
            $request,
            $attribute->is_feature ? 'features' : 'attributes',
            $attribute->module_key,
            'add'
        );

        $option = $this->service->createOption($attribute, $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Option added.',
            'data'    => new AttributeOptionResource($option),
        ], 201);
    }

    public function updateOption(UpdateAttributeOptionRequest $request, Attribute $attribute, AttributeOption $option): JsonResponse
    {
        abort_unless($option->attribute_id === $attribute->id, 404);

        $this->authorizeSharedAction(
            $request,
            $attribute->is_feature ? 'features' : 'attributes',
            $attribute->module_key,
            'edit'
        );

        $option = $this->service->updateOption($option, $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Option updated.',
            'data'    => new AttributeOptionResource($option),
        ]);
    }

    public function destroyOption(Attribute $attribute, AttributeOption $option): JsonResponse
    {
        abort_unless($option->attribute_id === $attribute->id, 404);

        $this->authorizeSharedAction(
            request(),
            $attribute->is_feature ? 'features' : 'attributes',
            $attribute->module_key,
            'delete'
        );

        $this->service->deleteOption($option);

        return response()->json(['success' => true, 'message' => 'Option deleted.', 'data' => null]);
    }

    private function authorizeSharedAction(Request $request, string $scope, string $moduleKey, string $action): void
    {
        $user = $request->user();

        abort_unless(
            $user && (
                $user->hasPermission("{$scope}-{$action}")
                || $user->hasPermission($this->moduleSharedPermission($moduleKey, $scope, $action))
            ),
            403
        );
    }

    private function moduleSharedPermission(string $moduleKey, string $scope, string $action): string
    {
        $slug = $this->normalizeModuleSlug($moduleKey);

        return "{$slug}-{$scope}-{$action}";
    }

    private function normalizeModuleSlug(string $moduleKey): string
    {
        return str_replace('_', '-', trim($moduleKey));
    }
}
