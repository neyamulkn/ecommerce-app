<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ContactSubmissionBulkActionRequest;
use App\Http\Requests\ContactFormSubmitRequest;
use App\Models\ContactFormSubmission;
use App\Services\ContactForms\ContactFormSubmissionService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use Throwable;

class ContactFormController extends Controller
{
    public function submit(
        ContactFormSubmitRequest $request,
        ContactFormSubmissionService $submissions
    ): JsonResponse
    {
        try {
            return ApiResponse::success(
                $submissions->submit($request->validated(), $request),
                'Form submitted successfully.'
            );
        } catch (InvalidArgumentException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        } catch (ValidationException $exception) {
            return ApiResponse::error('Please check the highlighted fields.', 422, $exception->errors());
        } catch (Throwable $exception) {
            Log::error('Public contact form submission failed.', [
                'exception' => $exception,
                'ip' => $request->ip(),
            ]);

            return ApiResponse::error('Unable to submit the form right now. Please try again later.', 500);
        }
    }

    /**
     * Get all submissions (admin only)
     */
    public function index(Request $request)
    {
        try {
            $perPage = max(1, min((int) $request->get('per_page', 15), 100));
            $status = $request->get('status', null);
            $formName = $request->get('form_name', null);

            $query = ContactFormSubmission::query();

            if ($status) {
                $query->where('status', $status);
            }

            if ($formName) {
                $query->where('form_name', 'like', "%{$formName}%");
            }

            $submissions = $query->orderBy('created_at', 'desc')
                ->paginate($perPage);

            return response()->json([
                'status' => true,
                'data' => $submissions,
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'status' => false,
                'message' => 'Failed to fetch submissions: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Get single submission
     */
    public function show($id)
    {
        try {
            $submission = ContactFormSubmission::find($id);

            if (!$submission) {
                return response()->json([
                    'status' => false,
                    'message' => 'Submission not found',
                ], 404);
            }

            // Mark as read
            if ($submission->status === 'unread') {
                $submission->update(['status' => 'read']);
            }

            return response()->json([
                'status' => true,
                'data' => $submission,
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'status' => false,
                'message' => 'Failed to fetch submission: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Update submission status or notes
     */
    public function update(Request $request, $id)
    {
        try {
            $submission = ContactFormSubmission::find($id);

            if (!$submission) {
                return response()->json([
                    'status' => false,
                    'message' => 'Submission not found',
                ], 404);
            }

            $validated = $request->validate([
                'status' => 'nullable|string|in:unread,read',
                'notes' => 'nullable|string|max:5000',
            ]);

            if (array_key_exists('status', $validated)) {
                abort_unless($request->user()?->hasPermission('contacts-status'), 403);
            }

            if (array_key_exists('notes', $validated)) {
                abort_unless($request->user()?->hasPermission('contacts-edit'), 403);
            }

            $submission->update($validated);

            return response()->json([
                'status' => true,
                'message' => 'Submission updated successfully',
                'data' => $submission,
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'status' => false,
                'message' => 'Failed to update submission: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Delete submission
     */
    public function destroy($id)
    {
        try {
            $submission = ContactFormSubmission::find($id);

            if (!$submission) {
                return response()->json([
                    'status' => false,
                    'message' => 'Submission not found',
                ], 404);
            }

            $submission->delete();

            return response()->json([
                'status' => true,
                'message' => 'Submission deleted successfully',
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'status' => false,
                'message' => 'Failed to delete submission: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function bulkAction(
        ContactSubmissionBulkActionRequest $request,
        ContactFormSubmissionService $submissions
    ): JsonResponse {
        $result = $submissions->bulkAction($request->validated());

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} enquiries updated; {$result['skipped_count']} skipped."
        );
    }

}
