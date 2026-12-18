<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Supplier extends Model
{
    use SoftDeletes;

    public const STATUS_ACTIVE = 'active';

    protected $fillable = [
        'supplier_no', 'name', 'type', 'contact_person', 'phone', 'email', 'address', 'tax_no',
        'currency', 'payment_terms_days', 'bank_details', 'note', 'status', 'created_by',
    ];

    protected $casts = ['payment_terms_days' => 'integer'];

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_ACTIVE);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
