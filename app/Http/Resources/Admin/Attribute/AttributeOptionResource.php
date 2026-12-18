<?php

namespace App\Http\Resources\Admin\Attribute;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttributeOptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'           => $this->id,
            'attribute_id' => $this->attribute_id,
            'label'        => $this->label,
            'value'        => $this->value,
            'icon'         => $this->icon,
            'color'        => $this->color,
            'status'       => $this->status,
            'sort_order'   => $this->sort_order,
        ];
    }
}
