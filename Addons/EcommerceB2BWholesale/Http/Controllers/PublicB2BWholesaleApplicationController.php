<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Http\Requests\SubmitB2BWholesaleApplicationRequest;
use Addons\EcommerceB2BWholesale\Http\Resources\B2BWholesaleApplicationResource;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use Addons\EcommerceB2BWholesale\Models\B2BWholesaleApplication;
use Addons\EcommerceB2BWholesale\Models\B2BWholesaleApplicationDocument;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleApplicationDocumentService;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleApplicationService;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleSettingsService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicB2BWholesaleApplicationController extends Controller
{
    public function __construct(
        private readonly B2BWholesaleApplicationService $applications,
        private readonly B2BWholesaleSettingsService $settings,
        private readonly B2BWholesaleApplicationDocumentService $documents,
    ) {}

    public function availability(): JsonResponse
    {
        return ApiResponse::success([
            'enabled' => (bool) $this->settings->value('applications.enabled', true),
            'path' => '/wholesale/apply',
        ]);
    }

    public function show(Request $request): JsonResponse
    {
        $customer = $this->customer($request);
        $current = $this->applications->currentFor($customer);
        $profile = B2BCustomerProfile::query()->with('customerGroup')->where('customer_id', $customer->id)->first();

        return ApiResponse::success([
            'settings' => [
                'enabled' => (bool) $this->settings->value('applications.enabled', true),
                'require_documents' => (bool) $this->settings->value('applications.require_documents', false),
                'allow_reapplication' => (bool) $this->settings->value('applications.allow_reapplication', true),
            ],
            'customer' => [
                'id' => $customer->id,
                'name' => $customer->name,
                'email' => $customer->email,
                'phone' => $customer->phone,
                'company_name' => $customer->company_name,
                'company_registration_no' => $customer->company_registration_no,
                'trade_license_no' => $customer->trade_license_no,
                'tax_no' => $customer->tax_no,
                'website' => $customer->website,
                'country_id' => $customer->present_country_id,
                'country' => $customer->present_country,
                'state' => $customer->present_state,
                'city' => $customer->present_city,
                'address' => $customer->present_address,
            ],
            'profile' => $profile ? [
                'status' => $profile->status,
                'group' => $profile->customerGroup?->name,
            ] : null,
            'application' => $current ? new B2BWholesaleApplicationResource($current) : null,
            'business_types' => $this->applications->businessTypes(),
        ]);
    }

    public function store(SubmitB2BWholesaleApplicationRequest $request): JsonResponse
    {
        $application = $this->applications->submit(
            $this->customer($request),
            $request->validated(),
            $request->file('documents', []),
        );

        return ApiResponse::success(new B2BWholesaleApplicationResource($application), 'Wholesale application submitted.', 201);
    }

    public function withdraw(Request $request, B2BWholesaleApplication $application): JsonResponse
    {
        $withdrawn = $this->applications->withdraw($application, $this->customer($request));

        return ApiResponse::success(new B2BWholesaleApplicationResource($withdrawn), 'Wholesale application withdrawn.');
    }

    public function document(Request $request, B2BWholesaleApplication $application, B2BWholesaleApplicationDocument $document): mixed
    {
        abort_unless($application->customer_id === $this->customer($request)->id && $document->application_id === $application->id, 404);

        return $this->documents->download($document);
    }

    private function customer(Request $request): mixed
    {
        $customer = $request->user()?->customer;
        abort_unless($customer, 403, 'A linked customer account is required.');

        return $customer;
    }
}
