<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Attribute;
use App\Models\AttributeGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AttributeItemController extends Controller
{
    public function store(Request $request, AttributeGroup $attributeGroup): JsonResponse
    {
        $validated = $request->validate([
            'name'       => ['required', 'string', 'max:100'],
            'icon'       => ['nullable', 'string', 'max:100'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'status'     => ['boolean'],
        ]);

        $validated['attribute_group_id'] = $attributeGroup->id;
        $validated['slug']               = $this->uniqueSlug($attributeGroup->id, $validated['name']);
        $validated['sort_order']         = $validated['sort_order'] ?? 0;
        $validated['status']             = $validated['status'] ?? true;

        $attribute = Attribute::create($validated);

        return response()->json([
            'success' => true,
            'message' => 'Attribute created successfully.',
            'data'    => $attribute,
        ], 201);
    }

    public function update(Request $request, AttributeGroup $attributeGroup, Attribute $attribute): JsonResponse
    {
        $validated = $request->validate([
            'name'       => ['required', 'string', 'max:100'],
            'icon'       => ['nullable', 'string', 'max:100'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'status'     => ['boolean'],
        ]);

        if ($attribute->name !== $validated['name']) {
            $validated['slug'] = $this->uniqueSlug($attributeGroup->id, $validated['name'], $attribute->id);
        }

        $attribute->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Attribute updated successfully.',
            'data'    => $attribute->fresh(),
        ]);
    }

    public function destroy(AttributeGroup $attributeGroup, Attribute $attribute): JsonResponse
    {
        $attribute->delete();

        return response()->json([
            'success' => true,
            'message' => 'Attribute deleted successfully.',
            'data'    => null,
        ]);
    }

    private function uniqueSlug(int $groupId, string $name, ?int $ignoreId = null): string
    {
        $base    = Str::slug($name) ?: Str::random(8);
        $slug    = $base;
        $counter = 2;

        while (
            Attribute::query()
                ->where('attribute_group_id', $groupId)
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
