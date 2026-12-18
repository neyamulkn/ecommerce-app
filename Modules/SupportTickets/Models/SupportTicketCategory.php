<?php

namespace Modules\SupportTickets\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SupportTicketCategory extends Model
{
    protected $table = 'support_ticket_categories';

    protected $fillable = [
        'name', 'slug', 'description', 'color', 'icon', 'sort_order', 'status', 'created_by',
    ];

    public function tickets(): HasMany
    {
        return $this->hasMany(SupportTicket::class, 'category_id');
    }
}
