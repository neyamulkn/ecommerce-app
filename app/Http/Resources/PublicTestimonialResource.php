<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicTestimonialResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'designation' => $this->designation,
            'company' => $this->company,
            'photo' => $this->photo,
            'rating' => $this->rating,
            'testimonial_text' => $this->testimonial_text,
            'video_url' => $this->video_url,
        ];
    }
}
