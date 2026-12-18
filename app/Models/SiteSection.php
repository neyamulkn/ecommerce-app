<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SiteSection extends Model
{
    protected $fillable = [
        'type', // 'header' or 'footer'
        'content',
    ];

    protected $casts = [
        'content' => 'array',
    ];
}
