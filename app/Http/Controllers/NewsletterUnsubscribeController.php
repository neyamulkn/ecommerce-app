<?php

namespace App\Http\Controllers;

use App\Models\NewsletterSubscriber;
use App\Services\NewsletterService;
use Illuminate\Contracts\View\View;

class NewsletterUnsubscribeController extends Controller
{
    public function show(NewsletterSubscriber $subscriber): View
    {
        return view('newsletter.unsubscribe', ['unsubscribed' => $subscriber->unsubscribed_at !== null]);
    }

    public function store(NewsletterSubscriber $subscriber, NewsletterService $newsletter): View
    {
        $newsletter->unsubscribe($subscriber);

        return view('newsletter.unsubscribe', ['unsubscribed' => true]);
    }
}
