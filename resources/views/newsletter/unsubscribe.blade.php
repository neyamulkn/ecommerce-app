<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Newsletter preferences</title>
    <style>body{font:16px/1.6 system-ui;background:#f8fafc;color:#0f172a;margin:0;padding:48px 20px}main{max-width:480px;margin:auto;background:white;padding:32px;border-radius:16px}button{background:#2563eb;color:white;border:0;border-radius:8px;padding:12px 20px;cursor:pointer}</style>
</head>
<body><main>
    <h1>{{ $unsubscribed ? 'You are unsubscribed' : 'Unsubscribe from our newsletter?' }}</h1>
    @if ($unsubscribed)
        <p>You will no longer receive our newsletter.</p>
    @else
        <p>Confirm below to stop receiving our newsletter.</p>
        <form method="POST">@csrf<button type="submit">Unsubscribe</button></form>
    @endif
</main></body>
</html>
