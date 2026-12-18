<?php

namespace Modules\CRM\Models;

use App\Models\ContactFormSubmission;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CrmContactSubmissionLink extends Model
{
    protected $fillable = [
        'contact_form_submission_id',
        'lead_id',
        'mode',
        'action',
        'automation_status',
        'attempts',
        'last_error',
        'processed_at',
    ];

    protected $casts = [
        'processed_at' => 'datetime',
    ];

    public function submission(): BelongsTo
    {
        return $this->belongsTo(ContactFormSubmission::class, 'contact_form_submission_id');
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(CrmLead::class, 'lead_id');
    }
}
