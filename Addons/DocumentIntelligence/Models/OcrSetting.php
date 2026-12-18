<?php

namespace Addons\DocumentIntelligence\Models;

use Illuminate\Database\Eloquent\Model;

class OcrSetting extends Model
{
    protected $table = 'ocr_settings';

    protected $fillable = [
        'provider',
        'enabled',
        'tesseract_path',
        'language',
        'enabled_document_types',
        'confidence_threshold',
        'manual_review_required',
        'auto_fill_enabled',
        'store_raw_text',
        'store_ocr_logs',
        'status',
    ];

    protected $casts = [
        'enabled' => 'boolean',
        'enabled_document_types' => 'array',
        'confidence_threshold' => 'integer',
        'manual_review_required' => 'boolean',
        'auto_fill_enabled' => 'boolean',
        'store_raw_text' => 'boolean',
        'store_ocr_logs' => 'boolean',
    ];

    public static function current(): self
    {
        $settings = static::query()->first();

        if (! $settings) {
            $settings = static::query()->create(static::defaults());
        }

        if ($settings->enabled_document_types === null) {
            $settings->update(['enabled_document_types' => static::defaults()['enabled_document_types']]);
        }

        return $settings;
    }

    public function isDocumentTypeEnabled(string $documentType): bool
    {
        return in_array($documentType, $this->enabled_document_types ?? [], true);
    }

    public static function defaults(): array
    {
        return require base_path('Addons/DocumentIntelligence/Config/settings.php');
    }
}
