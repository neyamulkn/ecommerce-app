<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Communication\MakeCommunicationAccountDefaultRequest;
use App\Http\Requests\Admin\Communication\SaveCommunicationAccountRequest;
use App\Http\Requests\Admin\Communication\SendTestEmailRequest;
use App\Http\Requests\Admin\Communication\SendTestSmsRequest;
use App\Http\Resources\CommunicationAccountResource;
use App\Models\CommunicationAccount;
use App\Services\Communication\CommunicationProviderRegistry;
use App\Services\CommunicationAccountService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class CommunicationAccountController extends Controller
{
    public function __construct(private readonly CommunicationAccountService $accounts) {}

    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success(CommunicationAccountResource::collection($this->accounts->list($request->query('channel'))));
    }

    public function providers(CommunicationProviderRegistry $registry): JsonResponse
    {
        return ApiResponse::success($registry->catalog());
    }

    public function store(SaveCommunicationAccountRequest $request): JsonResponse
    {
        return ApiResponse::success(new CommunicationAccountResource($this->accounts->save($request->validated(), null, $request->user()->id)), 'Sender account created.', 201);
    }

    public function update(SaveCommunicationAccountRequest $request, CommunicationAccount $communicationAccount): JsonResponse
    {
        return ApiResponse::success(new CommunicationAccountResource($this->accounts->save($request->validated(), $communicationAccount, $request->user()->id)), 'Sender account updated.');
    }

    public function makeDefault(MakeCommunicationAccountDefaultRequest $request, CommunicationAccount $communicationAccount): JsonResponse
    {
        return ApiResponse::success(new CommunicationAccountResource($this->accounts->makeDefault($communicationAccount, $request->validated('usage'))), 'Default sender updated.');
    }

    public function test(CommunicationAccount $communicationAccount): JsonResponse
    {
        try {
            return ApiResponse::success(new CommunicationAccountResource($this->accounts->testConnection($communicationAccount)), 'Connection verified.');
        } catch (Throwable $exception) {
            report($exception);

            return ApiResponse::error($exception->getMessage() ?: 'Connection test failed.', 422);
        }
    }

    public function destroy(CommunicationAccount $communicationAccount): JsonResponse
    {
        $this->accounts->delete($communicationAccount);

        return ApiResponse::success(message: 'Sender account deleted.');
    }

    public function sendTestEmail(SendTestEmailRequest $request, CommunicationAccount $communicationAccount): JsonResponse
    {
        try {
            $this->accounts->sendTestEmail($communicationAccount, $request->validated('email'));

            return ApiResponse::success(message: 'Test email sent. Check your inbox and spam folder.');
        } catch (Throwable $exception) {
            report($exception);

            return ApiResponse::error('Could not send the test email. Check the account configuration and server logs.', 422);
        }
    }

    public function sendTestSms(SendTestSmsRequest $request, CommunicationAccount $communicationAccount): JsonResponse
    {
        try {
            $this->accounts->sendTestSms($communicationAccount, $request->validated('phone'));

            return ApiResponse::success(message: 'Test SMS sent. It may take a minute to arrive.');
        } catch (Throwable $exception) {
            report($exception);

            return ApiResponse::error($exception->getMessage() ?: 'Could not send the test SMS.', 422);
        }
    }

    public function sendDefaultTestEmail(SendTestEmailRequest $request): JsonResponse
    {
        try {
            $this->accounts->sendDefaultTestEmail($request->validated('email'));

            return ApiResponse::success(message: 'Fallback test email sent. Check your inbox and spam folder.');
        } catch (Throwable $exception) {
            report($exception);

            return ApiResponse::error('Could not send the fallback test email. Check the .env mail configuration and server logs.', 422);
        }
    }
}
