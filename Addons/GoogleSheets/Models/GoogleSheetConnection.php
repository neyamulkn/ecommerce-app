<?php

namespace Addons\GoogleSheets\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class GoogleSheetConnection extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid',
        'name',
        'sheet_url',
        'secret',
        'is_active',
        'field_mappings',
        'detected_columns',
        'lead_source',
        'lead_status',
        'lead_priority',
        'assigned_to',
        'store_unmapped_columns',
        'skip_duplicate_phone',
        'received_count',
        'last_received_at',
        'created_by',
        'updated_by',
    ];

    protected $hidden = ['secret'];

    protected $casts = [
        'secret' => 'encrypted',
        'is_active' => 'boolean',
        'field_mappings' => 'array',
        'detected_columns' => 'array',
        'store_unmapped_columns' => 'boolean',
        'skip_duplicate_phone' => 'boolean',
        'received_count' => 'integer',
        'last_received_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $connection): void {
            $connection->uuid ??= (string) Str::uuid();
            $connection->secret ??= self::newSecret();
        });
    }

    public static function newSecret(): string
    {
        return Str::random(48);
    }

    public function submissions(): HasMany
    {
        return $this->hasMany(GoogleSheetSubmission::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function webhookUrl(): string
    {
        return url("/api/v1/google-sheets/webhook/{$this->uuid}");
    }
}
