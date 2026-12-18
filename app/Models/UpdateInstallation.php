<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UpdateInstallation extends Model
{
    protected $fillable = [
        'purchase_code',
        'domain',
        'normalized_domain',
        'customer_name',
        'customer_email',
        'current_version',
        'domain_active',
        'activation_status',
        'last_check_at',
        'last_check_ip',
        'notes',
    ];

    protected $casts = [
        'domain_active' => 'boolean',
        'last_check_at' => 'datetime',
    ];
}
