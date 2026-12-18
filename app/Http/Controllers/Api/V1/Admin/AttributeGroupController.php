<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AttributeGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AttributeGroupController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'module_type' => ['required', 'string', 'max:50'],
        ]);

        $groups = AttributeGroup::query()
            ->where('module_type', $validated['module_type'])
            ->with(['attributes' => fn ($q) => $q->orderBy('sort_order')->orderBy('name')])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $groups,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'module_type' => ['required', 'string', 'max:50'],
            'name'        => ['required', 'string', 'max:100'],
            'sort_order'  => ['nullable', 'integer', 'min:0'],
            'status'      => ['boolean'],
        ]);

        $validated['slug']       = $this->uniqueSlug($validated['module_type'], $validated['name']);
        $validated['sort_order'] = $validated['sort_order'] ?? 0;
        $validated['status']     = $validated['status'] ?? true;

        $group = AttributeGroup::create($validated);

        return response()->json([
            'success' => true,
            'message' => 'Attribute group created successfully.',
            'data'    => $group,
        ], 201);
    }

    public function update(Request $request, AttributeGroup $attributeGroup): JsonResponse
    {
        $validated = $request->validate([
            'name'       => ['required', 'string', 'max:100'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'status'     => ['boolean'],
        ]);

        if ($attributeGroup->name !== $validated['name']) {
            $validated['slug'] = $this->uniqueSlug($attributeGroup->module_type, $validated['name'], $attributeGroup->id);
        }

        $attributeGroup->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Attribute group updated successfully.',
            'data'    => $attributeGroup->fresh(),
        ]);
    }

    public function destroy(AttributeGroup $attributeGroup): JsonResponse
    {
        $attributeGroup->delete();

        return response()->json([
            'success' => true,
            'message' => 'Attribute group deleted successfully.',
            'data'    => null,
        ]);
    }

    private function uniqueSlug(string $moduleType, string $name, ?int $ignoreId = null): string
    {
        $base    = Str::slug($name) ?: Str::random(8);
        $slug    = $base;
        $counter = 2;

        while (
            AttributeGroup::query()
                ->where('module_type', $moduleType)
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where('slug', $slug)
                ->exists()
        ) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }
}
