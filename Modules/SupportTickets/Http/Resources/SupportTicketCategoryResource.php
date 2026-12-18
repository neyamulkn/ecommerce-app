<?php

namespace Modules\SupportTickets\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class SupportTicketCategoryResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id'           => $this->id,
            'name'         => $this->name,
            'slug'         => $this->slug,
            'description'  => $this->description,
            'color'        => $this->color,
            'icon'         => $this->icon,
            'sort_order'   => $this->sort_order,
            'status'       => $this->status,
            'tickets_count'=> $this->whenCounted('tickets'),
            'created_at'   => $this->created_at?->toISOString(),
        ];
    }
}
