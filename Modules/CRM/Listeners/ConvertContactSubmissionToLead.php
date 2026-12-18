<?php

namespace Modules\CRM\Listeners;

use App\Events\ContactFormSubmitted;
use App\Models\ContactFormSubmission;
use Modules\CRM\Services\ContactSubmissionLeadService;
use Throwable;

class ConvertContactSubmissionToLead
{
    public function __construct(private readonly ContactSubmissionLeadService $leads) {}

    public function handle(ContactFormSubmitted $event): void
    {
        $submission = ContactFormSubmission::query()->find($event->submissionId);

        if (! $submission) {
            return;
        }

        try {
            $this->leads->processAutomatic($submission);
        } catch (Throwable $exception) {
            try {
                $this->leads->markFailed($event->submissionId, $exception);
            } catch (Throwable $statusException) {
                report($statusException);
            }

            report($exception);
        }
    }
}
