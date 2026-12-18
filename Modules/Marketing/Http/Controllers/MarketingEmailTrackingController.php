<?php

namespace Modules\Marketing\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Response;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Services\MarketingEmailTrackingService;

class MarketingEmailTrackingController extends Controller
{
    private const PIXEL = 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

    public function __construct(private readonly MarketingEmailTrackingService $tracking) {}

    public function open(string $token): Response
    {
        $recipient = MarketingCampaignRecipient::query()
            ->where('tracking_token', $token)
            ->first();

        if ($recipient) {
            $this->tracking->recordOpen($recipient);
        }

        return response(base64_decode(self::PIXEL), 200, [
            'Content-Type' => 'image/gif',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
        ]);
    }

}
