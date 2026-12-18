<?php

namespace Modules\Marketing\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Services\MarketingUnsubscribeService;

class MarketingUnsubscribeController extends Controller
{
    public function __construct(private readonly MarketingUnsubscribeService $unsubscribes) {}

    public function show(string $token): View
    {
        $recipient = $this->recipient($token);

        return $this->page($recipient, $this->unsubscribes->isSuppressed('email', $recipient->email));
    }

    public function store(string $token): View
    {
        $recipient = $this->recipient($token);
        $this->unsubscribes->unsubscribe($recipient);

        return $this->page($recipient, true);
    }

    private function recipient(string $token): MarketingCampaignRecipient
    {
        return MarketingCampaignRecipient::query()
            ->where('tracking_token', $token)
            ->whereNotNull('email')
            ->firstOrFail();
    }

    private function page(MarketingCampaignRecipient $recipient, bool $unsubscribed): View
    {
        return view('marketing::unsubscribe', [
            'recipient' => $recipient,
            'unsubscribed' => $unsubscribed,
            'maskedEmail' => $this->maskEmail((string) $recipient->email),
        ]);
    }

    private function maskEmail(string $email): string
    {
        [$local, $domain] = array_pad(explode('@', $email, 2), 2, '');
        $visible = mb_substr($local, 0, min(2, mb_strlen($local)));

        return $visible.str_repeat('•', max(3, mb_strlen($local) - mb_strlen($visible))).'@'.$domain;
    }
}
