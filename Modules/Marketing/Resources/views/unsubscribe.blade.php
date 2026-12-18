<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $unsubscribed ? 'Unsubscribed' : 'Email preferences' }} · {{ config('app.name') }}</title>
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f8fafc; color: #0f172a; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        .card { width: 100%; max-width: 520px; overflow: hidden; border: 1px solid #e2e8f0; border-radius: 20px; background: #fff; box-shadow: 0 20px 50px rgba(15, 23, 42, .08); }
        .content { padding: 36px; text-align: center; }
        .icon { width: 52px; height: 52px; display: grid; place-items: center; margin: 0 auto 20px; border-radius: 16px; background: #ecfdf5; color: #047857; font-size: 24px; }
        h1 { margin: 0; font-size: 24px; line-height: 1.25; }
        p { margin: 12px 0 0; color: #64748b; font-size: 14px; line-height: 1.65; }
        .email { display: inline-block; margin-top: 18px; padding: 8px 12px; border-radius: 999px; background: #f1f5f9; color: #334155; font-size: 13px; font-weight: 600; }
        button { width: 100%; margin-top: 24px; border: 0; border-radius: 10px; padding: 12px 18px; background: #0f172a; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
        button:hover { background: #1e293b; }
        .brand { border-top: 1px solid #f1f5f9; padding: 16px 24px; text-align: center; color: #94a3b8; font-size: 12px; }
    </style>
</head>
<body>
    <main class="card">
        <section class="content">
            <div class="icon" aria-hidden="true">{{ $unsubscribed ? '✓' : '✉' }}</div>
            @if ($unsubscribed)
                <h1>You are unsubscribed</h1>
                <p>You will no longer receive marketing emails from {{ config('app.name') }}. Important account and order emails will continue as usual.</p>
            @else
                <h1>Stop marketing emails?</h1>
                <p>Confirm below and we will stop sending promotional campaigns to this email address.</p>
                <form method="POST" action="{{ route('marketing.unsubscribe.store', ['token' => $recipient->tracking_token]) }}">
                    @csrf
                    <button type="submit">Unsubscribe from marketing emails</button>
                </form>
            @endif
            <span class="email">{{ $maskedEmail }}</span>
        </section>
        <footer class="brand">{{ config('app.name') }}</footer>
    </main>
</body>
</html>
