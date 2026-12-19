<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Demo payment</title>
    <style>
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f1f5f9; color: #0f172a; font: 16px/1.5 system-ui, sans-serif; }
        main { width: min(92vw, 380px); background: #fff; border-radius: 20px; padding: 28px; box-sizing: border-box; box-shadow: 0 10px 30px -15px rgba(15, 23, 42, .35); text-align: center; }
        p { margin: 0 0 8px; color: #64748b; font-size: 14px; }
        h1 { margin: 0 0 20px; font-size: 30px; }
        button { width: 100%; height: 48px; margin-top: 10px; border: 1px solid #cbd5e1; border-radius: 12px; background: #fff; font: 600 15px system-ui, sans-serif; cursor: pointer; }
        .pay { border: 0; background: #059669; color: #fff; }
    </style>
</head>
<body>
<main>
    <p>Demo payment page. No real money.</p>
    <h1>{{ $payment['currency'] }} {{ number_format($payment['amount'], 2) }}</h1>
    @foreach (['success' => 'Pay now', 'failed' => 'Card is refused', 'cancelled' => 'Cancel and go back'] as $result => $label)
        <form method="post" action="{{ route('ecommerce.payments.demo.finish', [$number, $result]) }}">
            <button class="{{ $result === 'success' ? 'pay' : '' }}">{{ $label }}</button>
        </form>
    @endforeach
</main>
</body>
</html>
