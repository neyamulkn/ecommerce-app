<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ContactFormSubmission;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\CRM\Http\Requests\ConvertContactSubmissionLeadRequest;
use Modules\CRM\Services\ContactSubmissionLeadService;

class ContactSubmissionLeadController extends Controller
{
    public function __construct(private readonly ContactSubmissionLeadService $leads) {}

    public function status(Request $request, ContactFormSubmission $submission): JsonResponse
    {
        return ApiResponse::success($this->leads->status($submission, $request->user()));
    }

    public function convert(ConvertContactSubmissionLeadRequest $request, ContactFormSubmission $submission): JsonResponse
    {
        $result = $this->leads->convert($submission, $request->user(), 'manual', $request->validated());
        $message = $result['action'] === 'created'
            ? 'CRM lead created and linked.'
            : 'Submission linked to the matching CRM lead.';

        return ApiResponse::success($result, $message);
    }
}
