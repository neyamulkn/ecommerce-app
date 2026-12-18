<?php

namespace App\Http\Requests\Backup;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBackupSettingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user();
    }

    public function rules(): array
    {
        return [
            'auto_backup_enabled' => ['required', 'boolean'],
            'auto_backup_type' => ['sometimes', Rule::in(['database'])],
            'auto_backup_frequency' => ['required', Rule::in(['daily', 'weekly', 'monthly'])],
            'auto_backup_time' => ['required', 'date_format:H:i'],
            'backup_disk' => ['required', Rule::in(['local', 's3'])],
            'retention_limit' => ['required', 'integer', 'min:1', 'max:100'],
            'auto_delete_old_backups' => ['required', 'boolean'],
            'backup_before_update' => ['required', 'boolean'],
        ];
    }
}
