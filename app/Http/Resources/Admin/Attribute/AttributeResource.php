<?php

namespace App\Http\Resources\Admin\Attribute;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttributeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id,
            'module_key'       => $this->module_key,
            'group_name'       => $this->group_name,
            'name'             => $this->name,
            'slug'             => $this->slug,
            'type'             => $this->type,
            'is_feature'       => $this->is_feature,
            'placeholder'      => $this->placeholder,
            'default_value'    => $this->default_value,
            'validation_rules' => $this->validation_rules,
            'is_required'      => $this->is_required,
            'is_filterable'    => $this->is_filterable,
            'is_searchable'    => $this->is_searchable,
            'show_in_listing'  => $this->show_in_listing,
            'show_in_details'  => $this->show_in_details,
            'status'           => $this->status,
            'sort_order'       => $this->sort_order,
            'options_count'    => $this->whenCounted('options'),
            'options'          => AttributeOptionResource::collection($this->whenLoaded('options')),
        ];
    }
}
