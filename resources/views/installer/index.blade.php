<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <title>{{ config('runtime.product_name', 'Application') }} Installer</title>
    <style>
        :root { color-scheme: light; --ink:#0c1b46; --muted:#5b6c8b; --line:#dce6f3; --brand:#0b6df4; --brand2:#1464db; --soft:#f2f7ff; --danger:#b42318; --ok:#079451; }
        * { box-sizing:border-box; }
        body { margin:0; min-height:100vh; font-family:Poppins,sans-serif,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; font-weight:400; color:var(--ink); background:radial-gradient(circle at top left,#e5f1ff 0,transparent 42%),linear-gradient(135deg,#f5f9ff,#eaf2fb); }
        .shell { width:min(1000px,calc(100% - 32px)); margin:28px auto; }
        .installer-panel { overflow:hidden; border:1px solid #d8e5f4; border-radius:22px; background:#fff; box-shadow:0 22px 70px rgba(32,77,136,.12); }
        .header { display:flex; align-items:center; justify-content:space-between; gap:18px; min-height:82px; padding:16px 30px; border-bottom:1px solid var(--line); background:linear-gradient(110deg,#f7fbff,#eef6ff); }
        .header-title { display:flex; align-items:center; min-width:0; gap:18px; }
        .header-heading { display:grid; min-width:0; gap:3px; padding-left:18px; border-left:1px solid #c9d8ec; }
        .header-heading span { color:var(--muted); font-size:11px; }
        .product-logo { display:block; width:155px; max-height:38px; height:auto; flex:0 0 auto; object-fit:contain; }
        h1 { margin:0; font-size:14px; font-weight:700; line-height:1.2; }
        .version-label { padding:6px 10px; border-radius:999px; background:#e5f0ff; color:var(--brand); font-size:12px; font-weight:700; white-space:nowrap; }
        .lead,.muted { color:var(--muted); }
        .lead { font-size:14px; line-height:1.5; }
        .layout { display:block; }
        .steps { position:relative; display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); padding:20px 25px 18px; border-bottom:1px solid var(--line); background:#fff; }
        .steps::before { position:absolute; top:35px; right:8%; left:8%; height:2px; background:#dce5f2; content:""; }
        .step { position:relative; z-index:1; display:flex; flex-direction:column; gap:7px; align-items:center; min-width:0; color:var(--muted); font-size:13px; text-align:center; font-weight:600; }
        .step.active { color:var(--brand); font-weight:700; }
        .step.done { color:var(--ok); }
        .number { width:30px; height:30px; display:grid; place-items:center; flex:0 0 auto; border:3px solid #fff; border-radius:50%; background:#e8edf5; color:#31415d; font-size:12px; font-weight:700; box-shadow:0 0 0 1px #dce5f2; }
        .active .number { background:var(--brand); color:#fff; }
        .done .number { background:#dff8e9; color:var(--ok); }
        .content { --content-pad:clamp(24px,4vw,40px); min-height:510px; padding:var(--content-pad); }
        .content-welcome { background:radial-gradient(circle at 80% 54%,rgba(154,205,255,.48),transparent 41%),radial-gradient(circle at 5% 90%,rgba(218,237,255,.75),transparent 40%),linear-gradient(125deg,#fff 7%,#f0f8ff 70%,#e6f3ff); }
        .content-welcome .actions { border-top-color:#cfe2f7; }
        .content-complete { background:linear-gradient(180deg,#f8fcff 0,#fff 58%); }
        h2 { margin:0; font-size:clamp(23px,3vw,30px); font-weight:750; line-height:1.18; }
        h3 { margin:0 0 6px; font-size:16px; }
        .step-eyebrow { margin:0 0 10px; color:var(--brand); font-size:11px; font-weight:800; letter-spacing:.09em; text-transform:uppercase; }
        .welcome-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(250px,43%); align-items:center; min-height:365px; gap:15px; }
        .welcome-copy { max-width:430px; }
        .welcome-copy h2 { font-size:clamp(30px,4vw,42px); }
        .welcome-copy .muted { max-width:390px; font-size:15px; line-height:1.7; }
        .welcome-art { display:block; width:100%; max-height:390px; object-fit:contain; }
        .welcome-benefits { display:grid; gap:13px; margin:28px 0 0; padding:0; list-style:none; color:#203255; font-size:14px; font-weight:600; }
        .welcome-benefits li { display:flex; align-items:center; gap:10px; }
        .welcome-benefits li::before { display:grid; place-items:center; width:21px; height:21px; flex:0 0 auto; border-radius:50%; background:#0ca956; color:#fff; font-size:12px; content:"✓"; }
        .action-note { color:var(--muted); font-size:12px; }
        .section-head { margin-bottom:22px; }
        .section-head .muted { font-size:14px; line-height:1.5; }
        .notice.error { margin:0 0 18px; color:var(--danger); font-size:14px; line-height:1.5; }
        .requirements-head { margin-bottom:18px; }
        .requirements-head .muted { margin:7px 0 0; font-size:14px; }
        .checks { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
        .check { display:grid; grid-template-columns:26px minmax(0,1fr); gap:10px; align-items:center; min-height:70px; padding:10px 12px; border:1px solid var(--line); border-radius:14px; background:#f8fbfd; }
        .check.fail { border-color:#fecaca; background:#fff8f7; }
        .check strong { display:block; font-size:14px; font-weight:600; line-height:1.35; }
        .check .icon { width:24px; height:24px; display:grid; place-items:center; border-radius:50%; font-weight:700; }
        .check.pass .icon { color:var(--ok); background:#d1fae5; }
        .check.fail .icon { color:var(--danger); background:#fee2e2; }
        .check small { display:block; margin-top:3px; color:var(--muted); font-size:12px; line-height:1.4; overflow-wrap:anywhere; }
        .check.fail small { color:var(--danger); }
        .grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:17px; }
        .span-2 { grid-column:1 / -1; }
        label { display:block; margin-bottom:5px; font-size:12px; font-weight:700; }
        .display-label { display:block; margin-bottom:7px; font-size:13px; font-weight:700; }
        .required-mark { color:var(--danger); }
        input,select { width:100%; height:40px; border:1px solid #d6e0ed; border-radius:5px; background:#fff; padding:0 11px; color:var(--ink); font:inherit; font-size:13px; outline:none; }
        input:focus,select:focus { border-color:var(--brand); box-shadow:0 0 0 2px rgba(11,109,244,.12); }
        input[readonly] { background:#f8fafc; color:var(--muted); }
        .password-field { position:relative; }
        .password-field input { padding-right:44px; }
        .password-field input::-ms-reveal { display:none; }
        .license-fields { display:grid; gap:17px; max-width:640px; }
        .input-icon-field { position:relative; }
        .input-icon-field svg { position:absolute; top:50%; left:11px; width:17px; height:17px; color:var(--brand); transform:translateY(-50%); pointer-events:none; }
        .input-icon-field input { padding-left:37px; font-family:ui-monospace,SFMono-Regular,Consolas,monospace; letter-spacing:.035em; }
        .license-valid { padding:19px; border:1px solid #bcebd2; border-radius:14px; background:linear-gradient(135deg,#ebfcf2,#f5fff9); }
        .license-valid h3 { display:flex; align-items:center; gap:9px; margin:0; color:#087a45; }
        .license-valid h3::before { display:grid; place-items:center; width:25px; height:25px; border-radius:50%; background:#0aa55a; color:#fff; content:"✓"; }
        .license-valid .summary { grid-template-columns:1fr; gap:8px; margin:15px 0 0 34px; }
        .license-valid .summary div { display:grid; grid-template-columns:125px minmax(0,1fr); gap:10px; padding:0; border:0; background:transparent; font-size:13px; line-height:1.5; }
        .license-valid .summary strong { font-weight:600; }
        .license-valid .summary span { overflow-wrap:anywhere; }
        .visibility-toggle { position:absolute; top:50%; right:3px; transform:translateY(-50%); display:grid; place-items:center; width:34px; height:34px; border:0; border-radius:4px; background:transparent; color:var(--muted); cursor:pointer; }
        .visibility-toggle:hover { background:#e8f5fb; color:var(--brand); }
        .visibility-toggle:focus-visible { outline:2px solid var(--brand); outline-offset:2px; }
        .visibility-toggle svg { width:17px; height:17px; }
        .visibility-toggle .is-hidden { display:none; }
        .field-error { margin:5px 0 0; color:var(--danger); font-size:12px; }
        .field-hint { margin:5px 0 0; color:var(--muted); font-size:12px; }
        .site-url { min-height:40px; display:flex; align-items:center; padding:0 11px; border:1px solid #d6e0ed; border-radius:5px; background:#f8fafc; color:var(--muted); font-size:13px; overflow-wrap:anywhere; }
        .demo-choice { display:flex; gap:12px; align-items:flex-start; margin-top:18px; padding:15px; border:1px solid var(--line); border-radius:13px; background:#f8fbfd; cursor:pointer; }
        .demo-choice input { width:18px; height:18px; flex:0 0 auto; margin:2px 0 0; accent-color:var(--brand); }
        .demo-choice strong { display:block; font-size:14px; font-weight:600; }
        .demo-choice small { display:block; margin-top:4px; color:var(--muted); font-size:12px; font-weight:400; line-height:1.5; }
        .actions { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-top:30px; padding-top:20px; border-top:1px solid var(--line); }
        .action-group { display:flex; flex-wrap:wrap; gap:10px; }
        .button { appearance:none; display:inline-flex; align-items:center; justify-content:center; gap:8px; min-height:44px; padding:0 18px; border:0; border-radius:9px; background:linear-gradient(135deg,var(--brand),var(--brand2)); color:#fff; font-size:14px; font-weight:700; line-height:1.25; text-decoration:none; cursor:pointer; box-shadow:0 7px 17px rgba(11,109,244,.17); }
        .button:disabled { cursor:not-allowed; opacity:.6; filter:saturate(.65); }
        .nav-arrow { width:17px; height:17px; flex:0 0 auto; }
        .button-back .nav-arrow { transform:rotate(180deg); }
        .js-step-next[aria-disabled="true"] .nav-arrow,.button[aria-busy="true"] .nav-arrow,.button:disabled .nav-arrow { display:none; }
        .button-spinner[hidden] { display:none; }
        .button-spinner { width:16px; height:16px; margin-right:9px; border:2px solid rgba(255,255,255,.45); border-top-color:#fff; border-radius:50%; animation:install-spin .8s linear infinite; }
        .button.secondary { border:1px solid #bed4f4; background:#f6faff; color:#173d85; box-shadow:none; }
        .button.disabled { opacity:.45; pointer-events:none; }
        .summary { display:grid; gap:10px; margin-top:20px; }
        .summary div { padding:13px 14px; border:1px solid var(--line); border-radius:13px; background:#f8fafc; }
        .install-progress[hidden] { display:none; }
        .install-progress { position:fixed; inset:0; z-index:50; display:grid; place-items:center; padding:20px; background:rgba(15,35,53,.78); backdrop-filter:blur(7px); }
        .install-progress-card { width:min(470px,100%); padding:clamp(26px,5vw,40px); border:1px solid #dbeafe; border-radius:24px; background:#fff; box-shadow:0 30px 90px rgba(15,35,53,.25); text-align:center; }
        .install-progress-visual { position:relative; width:88px; height:88px; display:grid; place-items:center; margin:0 auto 20px; border-radius:25px; background:#e8f5fb; color:var(--brand); box-shadow:0 0 0 9px #f1f9fc; }
        .install-progress-visual::before { content:""; position:absolute; inset:-9px; border:2px solid #7dd3fc; border-radius:34px; pointer-events:none; animation:install-pulse 2.8s ease-out infinite; }
        .install-progress-visual svg { width:43px; height:43px; }
        .install-progress h2 { font-size:clamp(23px,4vw,28px); }
        .install-progress p { margin:10px 0 0; color:var(--muted); font-size:14px; line-height:1.6; }
        .install-progress .install-wait { margin-top:20px; font-size:12px; }
        .install-progress .component-list { justify-content:center; margin-top:18px; }
        .install-progress .component-list li { font-size:12px; }
        .install-progress-indicator { display:flex; align-items:center; justify-content:center; gap:10px; margin-top:22px; color:var(--brand); font-size:13px; font-weight:800; }
        .install-progress-track { width:min(220px,100%); height:4px; overflow:hidden; margin:16px auto 0; border-radius:99px; background:#e0f2fe; }
        .install-progress-track::after { content:""; display:block; width:40%; height:100%; border-radius:inherit; background:var(--brand); animation:install-slide 2s ease-in-out infinite; }
        .component-summary { margin-top:20px; padding:16px; border:1px solid var(--line); border-radius:14px; background:#f8fafc; }
        .component-summary h3 { margin-bottom:4px; }
        .component-summary.completed { text-align:left; }
        .component-summary p { margin:0; color:var(--muted); font-size:13px; line-height:1.5; }
        .component-list { display:flex; flex-wrap:wrap; gap:8px; margin:13px 0 0; padding:0; list-style:none; }
        .component-list li { display:inline-flex; gap:7px; align-items:center; padding:7px 10px; border:1px solid var(--line); border-radius:9px; background:#fff; font-size:13px; font-weight:700; }
        .component-list small { color:var(--muted); font-size:11px; font-weight:500; }
        .install-spinner { width:22px; height:22px; flex:0 0 auto; border:3px solid #bae6fd; border-top-color:var(--brand); border-radius:50%; animation:install-spin .8s linear infinite; }
        .complete { text-align:center; }
        .complete-hero { position:relative; isolation:isolate; overflow:hidden; margin:calc(-1 * var(--content-pad)) calc(-1 * var(--content-pad)) 0; padding:29px var(--content-pad) 0; background:radial-gradient(circle at 50% 23%,#e0f2ff 0,transparent 40%),linear-gradient(180deg,#fff 0,#f2f9ff 100%); }
        .complete-hero > :not(.complete-celebration) { position:relative; z-index:1; }
        .complete-celebration { position:absolute; inset:0; z-index:0; overflow:hidden; pointer-events:none; }
        .complete-visual { position:relative; width:min(260px,100%); height:120px; display:grid; place-items:center; margin:0 auto 6px; pointer-events:none; }
        .complete-icon { width:82px; height:82px; display:grid; place-items:center; border:1px solid #a7f3d0; border-radius:50%; background:linear-gradient(145deg,#ecfdf5,#d1fae5); color:var(--ok); box-shadow:0 12px 30px rgba(4,120,87,.15); animation:complete-pop .65s cubic-bezier(.2,1.4,.4,1) both; }
        .complete-icon svg { width:48px; height:48px; }
        .complete-icon path { stroke-dasharray:40; stroke-dashoffset:40; animation:complete-check .5s ease-out .4s forwards; }
        .complete-spark { position:absolute; top:50%; left:50%; width:9px; height:9px; margin:-4.5px; border-radius:3px; background:#38bdf8; opacity:0; animation:complete-spark 1.8s ease-out .3s 4 forwards; }
        .complete-spark:nth-child(4) { top:35%; left:15%; --x:-38px; --y:65px; background:#f59e0b; }
        .complete-spark:nth-child(5) { top:30%; left:85%; --x:38px; --y:70px; background:#38bdf8; animation-delay:.4s; }
        .complete-spark:nth-child(6) { top:65%; left:10%; --x:35px; --y:65px; background:#34d399; animation-delay:.48s; }
        .complete-spark:nth-child(7) { top:60%; left:90%; --x:-35px; --y:70px; background:#f472b6; animation-delay:.36s; }
        .complete-firework { position:absolute; top:28%; left:13%; width:6px; height:6px; border-radius:50%; background:#f59e0b; box-shadow:0 -26px #f59e0b,19px -19px #38bdf8,27px 0 #34d399,19px 19px #f472b6,0 27px #38bdf8,-19px 19px #f59e0b,-27px 0 #34d399,-19px -19px #f472b6; opacity:0; animation:firework-burst 1.8s ease-out .2s 4 both; }
        .complete-firework:nth-child(2) { top:18%; left:86%; animation-delay:.42s; }
        .complete-firework:nth-child(3) { top:75%; left:75%; animation-delay:.65s; }
        .complete h2 { font-size:clamp(26px,4vw,34px); }
        .complete .lead { max-width:440px; margin:8px auto 0; line-height:1.5; }
        .admin-credentials {max-width: 540px; margin: 15px auto 5px; padding:18px 20px; border:1px solid var(--line); border-radius:15px; background:#f8fafc; text-align:left; }
        .admin-credentials h3 { margin-bottom:12px; color:var(--ink); }
        .admin-credentials dl { display:grid; grid-template-columns:90px minmax(0,1fr); gap:9px 14px; margin:0; font-size:14px; }
        .admin-credentials dt { color:var(--muted); }
        .admin-credentials dd { min-width:0; margin:0; font-weight:700; overflow-wrap:anywhere; }
        .admin-credentials .password-field { max-width:360px; }
        .admin-credentials input[readonly] { background:#fff; color:var(--ink); }
        .admin-credentials-compact { display:flex; gap:13px; align-items:center; }
        .admin-credentials-compact h3 { margin:0 0 3px; }
        .admin-credentials-compact p { margin:0; color:var(--muted); font-size:14px; line-height:1.5; }
        .admin-ready-icon { display:grid; place-items:center; flex:0 0 auto; width:42px; height:42px; border-radius:12px; background:#dcfce7; color:var(--ok); }
        .admin-ready-icon svg { width:21px; height:21px; }
        .complete .actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; width:min(540px,100%); margin:22px auto 0; padding-top:0; border-top:0; margin-bottom: 3px; }
        .complete .actions .button { min-height:54px; gap:9px; }
        .complete .actions svg { width:18px; height:18px; flex:0 0 auto; }
        .completion-details { width:min(780px,100%); margin:26px auto 0; }
        .destination-banner { position:relative; overflow:hidden; height:170px; margin:25px calc(-1 * var(--content-pad)) 0; }
        .destination-banner img { display:block; width:100%; height:100%; object-fit:cover; object-position:center 68%; }
        .destination-banner span { position:absolute; right:22px; bottom:16px; padding:6px 10px; border-radius:8px; background:rgba(255,255,255,.88); color:#173d85; font-size:12px; font-weight:700; }
        @keyframes install-spin { to { transform:rotate(360deg); } }
        @keyframes install-pulse { 0% { transform:scale(.96); opacity:.65; } 75%,100% { transform:scale(1.2); opacity:0; } }
        @keyframes install-slide { 0% { transform:translateX(-110%); opacity:.4; } 50% { opacity:1; } 100% { transform:translateX(350%); opacity:.4; } }
        @keyframes complete-pop { from { transform:scale(.5); opacity:0; } to { transform:scale(1); opacity:1; } }
        @keyframes complete-check { to { stroke-dashoffset:0; } }
        @keyframes complete-spark { 0% { transform:translate(0,0) scale(.3) rotate(0); opacity:0; } 20% { opacity:1; } 70%,100% { transform:translate(var(--x),var(--y)) scale(1) rotate(70deg); opacity:0; } }
        @keyframes firework-burst { 0% { transform:scale(.1); opacity:0; } 15% { opacity:1; } 70%,100% { transform:scale(1.3); opacity:0; } }
        @media (prefers-reduced-motion:reduce) { .button-spinner,.install-spinner,.install-progress-visual::before,.install-progress-track::after,.complete-icon,.complete-icon path,.complete-spark,.complete-firework { animation:none; } .install-progress-visual::before { opacity:.25; } .install-progress-track::after { transform:translateX(75%); opacity:.5; } .complete-icon path { stroke-dashoffset:0; } .complete-firework { display:none; } }
        @media (max-width:800px) { .welcome-grid { grid-template-columns:minmax(0,1fr) minmax(220px,40%); } }
        @media (max-width:620px) { .shell { width:min(100% - 20px,1040px); margin:12px auto; } .header { min-height:70px; padding:13px 18px; } .header-title { gap:10px; } .header-heading { padding-left:10px; } .header-heading h1 { font-size:11px; } .header-heading span { display:none; } .product-logo { width:115px; max-height:30px; } .version-label { font-size:10px; } h2 { font-size:23px; } .lead,.section-head .muted { font-size:13px; } .content { min-height:0; padding:25px 20px; } .steps { gap:0; overflow-x:auto; padding:15px 8px 14px; } .steps::before { top:29px; } .step { min-width:68px; font-size:10px; } .number { width:27px; height:27px; font-size:11px; } .welcome-grid { grid-template-columns:1fr; gap:0; } .welcome-copy h2 { font-size:30px; } .welcome-art { max-height:250px; } .welcome-benefits { margin-top:20px; } .grid,.checks,.complete .actions { grid-template-columns:1fr; } .license-valid .summary { grid-template-columns:1fr; } .span-2 { grid-column:auto; } .actions { flex-wrap:wrap; } .action-note { display:none; } .button { font-size:13px; padding:0 13px; } .destination-banner { margin:24px -20px -25px; height:125px; } }
        @media (max-width:620px) { .content { --content-pad:20px; } .complete-hero { margin-top:-25px; padding-top:25px; } .complete .actions { gap:9px; } .destination-banner { height:125px; margin-top:23px; margin-bottom:0; } }
    </style>
</head>
<body>
@php
    $stepLabels = [
        'welcome' => 'Welcome',
        'requirements' => 'Requirements',
        'authority' => 'License',
        'configuration' => 'Database',
        'administrator' => 'Install',
        'complete' => 'Complete',
    ];
    $currentIndex = array_search($step, $steps, true);
    $productName = (string) config('runtime.product_name', 'Your site');
    $productLogoPath = 'assets/images/logo/main-logo.svg';
    $productLogoUrl = is_file(public_path($productLogoPath)) ? asset($productLogoPath) : null;
    $licensedComponents = collect($state['packages'] ?? [])->filter(fn ($package) => is_array($package) && ($package['active'] ?? false))->values();
    $installedComponents = collect($state['installed_packages'] ?? [])->filter(fn ($package) => is_array($package) && isset($package['slug']))->values();
    $skippedComponents = collect($state['skipped_packages'] ?? [])->filter(fn ($package) => is_array($package) && isset($package['name']))->values();
@endphp
<main class="shell">
    <div class="installer-panel">
    <header class="header">
        <div class="header-title">
            @if($productLogoUrl)
                <img class="product-logo" src="{{ $productLogoUrl }}" alt="{{ $productName }}" width="260" height="54">
            @endif
            <div class="header-heading">
                <h1>{{ $productName }} Installer</h1>
                <span>Ecommerce platform</span>
            </div>
        </div>
        <span class="version-label">v{{ config('runtime.release', '1.0.0') }}</span>
    </header>

    <div class="layout">
        <nav class="steps" aria-label="Installation progress" style="grid-template-columns:repeat({{ count($steps) }},minmax(0,1fr))">
            @foreach($steps as $index => $item)
                <div class="step {{ $step === $item ? 'active' : '' }} {{ $index < $currentIndex ? 'done' : '' }}" @if($step === $item) aria-current="step" @endif>
                    <span class="number">{{ $index < $currentIndex ? '✓' : $index + 1 }}</span>
                    <span>{{ $stepLabels[$item] }}</span>
                </div>
            @endforeach
        </nav>

        <section class="content {{ $step === 'welcome' ? 'content-welcome' : ($step === 'complete' ? 'content-complete' : '') }}">
            @if($rateLimitSeconds > 0)
                <div id="rate-limit-notice" class="notice error">
                    Too many verification attempts. For your security, try again in
                    <strong><span id="rate-limit-countdown">{{ $rateLimitSeconds }}</span> seconds</strong>.
                </div>
            @elseif(session('error'))
                <div class="notice error">{{ session('error') }}</div>
            @endif
            @if($errors->any())
                <div class="notice error">Please correct the highlighted fields and try again.</div>
            @endif

            @if($step === 'welcome')
                <div class="welcome-grid">
                    <div class="welcome-copy">
                        <p class="step-eyebrow">Get started</p>
                        <h2>Welcome to {{ $productName }} Installer</h2>
                        <p class="muted">Your online store platform is a few simple steps away. We will check your server{{ ($licenseStep ?? true) ? ', verify your license' : '' }} and prepare your site.</p>
                        <ul class="welcome-benefits">
                            <li>Quick and guided setup</li>
                            @if($licenseStep ?? true)
                                <li>Secure license verification</li>
                                <li>Licensed modules ready to install</li>
                            @else
                                <li>Online store ready out of the box</li>
                                <li>Sample products and pages to explore</li>
                            @endif
                        </ul>
                    </div>
                    <img class="welcome-art" src="{{ asset('assets/images/installer/store-welcome.svg') }}" alt="Online store illustration" width="600" height="640">
                </div>
                <div class="actions">
                    <span class="action-note">Set up your online store with confidence.</span>
                    <a class="button" href="{{ route('install.show', ['step' => 'requirements']) }}" title="Continue to server requirements">Next <svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></a>
                </div>
            @elseif($step === 'requirements')
                <div class="section-head requirements-head">
                    <h2>Server Requirements</h2>
                    <p class="muted">{{ $requirementsPassed ? 'Everything your site needs is ready. You can move to the next step.' : 'Some server settings need attention. Fix the marked items, then check again.' }}</p>
                </div>
                <div class="checks">
                    @foreach($requirements as $check)
                        <div class="check {{ $check['passed'] ? 'pass' : 'fail' }}">
                            <span class="icon">{{ $check['passed'] ? '✓' : '!' }}</span>
                            <div>
                                <strong>{{ $check['label'] }}</strong>
                                <small>{{ $check['current'] }}</small>
                            </div>
                        </div>
                    @endforeach
                </div>
                <div class="actions">
                    <div class="action-group">
                        <a class="button secondary button-back" href="{{ route('install.show', ['step' => 'welcome']) }}" title="Back to welcome"><svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>Back</a>
                        @unless($requirementsPassed)
                            <a class="button secondary" href="{{ route('install.show', ['step' => 'requirements']) }}" title="Check server requirements again">Recheck</a>
                        @endunless
                    </div>
                    <a class="button js-step-next {{ $requirementsPassed ? '' : 'disabled' }}" href="{{ route('install.show', ['step' => ($licenseStep ?? true) ? 'authority' : 'configuration']) }}" title="Continue to the next step"><span class="button-spinner" aria-hidden="true" hidden></span><span class="button-label">Next</span><svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></a>
                </div>
            @elseif($step === 'authority')
                <div class="section-head">
                    <h2>License Verification</h2>
                    <p class="muted">Enter your license key to verify and activate this installation.</p>
                </div>
                @if(($state['status'] ?? null) === 'installed' && ! $accessUsable && ! session('error') && $rateLimitSeconds === 0)
                    <div class="notice error">This installation needs license verification before the site can be used. Your site data and administrator account are unchanged.</div>
                @endif
                @if($accessUsable && ! request()->boolean('reauthorize'))
                    <div class="license-valid">
                        <h3>License is valid!</h3>
                        <div class="summary">
                            <div><strong>Product</strong><span>{{ $productName }}</span></div>
                            <div><strong>Package Plan</strong><span>{{ filled($licenseDetails['plan_name'] ?? null) ? $licenseDetails['plan_name'] : 'Custom' }}</span></div>
                            <div><strong>Domain</strong><span>{{ $detectedDomain }}</span></div>
                            @if(isset($licenseDetails['domain_limit']))
                                <div><strong>Domain limit</strong><span>{{ (int) ($licenseDetails['domains_in_use'] ?? 0) }} of {{ (int) $licenseDetails['domain_limit'] }} in use</span></div>
                            @endif
                            @if($licensedComponents->isNotEmpty())
                                <div>
                                    <strong>Modules included</strong>
                                    <span>
                                        @foreach($licensedComponents as $component)
                                            {{ ucwords(str_replace(['-', '_'], ' ', (string) ($component['slug'] ?? 'Component'))) }}{{ $loop->last ? '' : ', ' }}
                                        @endforeach
                                    </span>
                                </div>
                            @endif
                            @if(filled($licenseDetails['license_expires_at'] ?? null))
                                <div><strong>Valid until</strong><span><time datetime="{{ $licenseDetails['license_expires_at'] }}">{{ \Carbon\CarbonImmutable::parse($licenseDetails['license_expires_at'])->format('d M Y') }}</time></span></div>
                            @endif
                        </div>
                    </div>
                    <div class="actions">
                        <a class="button secondary button-back" href="{{ route('install.show', ['step' => 'requirements']) }}" title="Back to server requirements"><svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>Back</a>
                        <a class="button secondary" href="{{ route('install.show', ['step' => 'authority', 'reauthorize' => 1]) }}">Reverify license</a>
                        <a class="button js-step-next" href="{{ route('install.show', ['step' => ($state['status'] ?? null) === 'installed' ? 'complete' : 'configuration']) }}" title="Continue to the next step"><span class="button-spinner" aria-hidden="true" hidden></span><span class="button-label">Next</span><svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></a>
                    </div>
                @else
                    <form id="authority-form" method="post" action="{{ route('install.activate') }}">
                        @csrf
                        <input id="browser_timezone" name="browser_timezone" type="hidden">
                        <input id="browser_language" name="browser_language" type="hidden">
                        <div class="license-fields">
                            <div>
                                <label for="access_code">License key <span class="required-mark" aria-hidden="true">*</span></label>
                                <div class="input-icon-field">
                                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M11 12 20 3l1 3-2 2 1 2-2 2-2-1-2 2"/></svg>
                                    <input id="access_code" name="access_code" type="text" minlength="8" maxlength="190" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="EGL-XXXX-XXXX-XXXX-XXXX" required>
                                </div>
                                @error('access_code')<p class="field-error">{{ $message }}</p>@enderror
                            </div>
                            <div>
                                <label for="customer_email">License email (optional)</label>
                                <input id="customer_email" name="customer_email" type="email" maxlength="190" autocomplete="email" placeholder="Email linked to your license" value="{{ old('customer_email') }}">
                                <p class="field-hint">Use the linked email, or enter one when using a new unassigned license.</p>
                                @error('customer_email')<p class="field-error">{{ $message }}</p>@enderror
                            </div>
                        </div>
                        <div class="actions">
                            <a class="button secondary button-back" href="{{ route('install.show', ['step' => 'requirements']) }}" title="Back to server requirements"><svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>Back</a>
                            <button
                                id="authority-submit"
                                class="button"
                                type="submit"
                                title="{{ $rateLimitSeconds > 0 ? "Please wait {$rateLimitSeconds} seconds" : 'Verify your license' }}"
                                @disabled($rateLimitSeconds > 0)
                            >
                                <span class="button-spinner" aria-hidden="true" hidden></span>
                                <span class="button-label">{{ $rateLimitSeconds > 0 ? "Try again in {$rateLimitSeconds}s" : 'Next' }}</span>
                                <svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
                            </button>
                        </div>
                    </form>
                @endif
            @elseif($step === 'configuration')
                <div class="section-head">
                    <h2>Database configuration</h2>
                    <p class="muted">Set your site name and enter your database connection details.</p>
                </div>
                <form id="configuration-form" method="post" action="{{ route('install.configure') }}">
                    @csrf
                    <div class="grid">
                        <div>
                            <label for="app_name">Site Name <span class="required-mark" aria-hidden="true">*</span></label>
                            <input id="app_name" name="app_name" maxlength="120" value="{{ old('app_name', config('runtime.product_name', config('app.name'))) }}" required>
                            @error('app_name')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <span class="display-label">Site URL</span>
                            <div class="site-url">{{ request()->getSchemeAndHttpHost() }}</div>
                            <input name="app_url" type="hidden" value="{{ request()->getSchemeAndHttpHost() }}">
                            @error('app_url')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <label for="db_host">Database Host <span class="required-mark" aria-hidden="true">*</span></label>
                            <input id="db_host" name="db_host" maxlength="190" value="{{ old('db_host', '127.0.0.1') }}" required>
                            @error('db_host')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <label for="db_port">Database Port <span class="required-mark" aria-hidden="true">*</span></label>
                            <input id="db_port" name="db_port" type="number" min="1" max="65535" value="{{ old('db_port', 3306) }}" required>
                            @error('db_port')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <label for="db_database">Database Name <span class="required-mark" aria-hidden="true">*</span></label>
                            <input id="db_database" name="db_database" maxlength="64" pattern="[A-Za-z0-9_$-]+" value="{{ old('db_database') }}" required>
                            @error('db_database')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <label for="db_username">Database Username <span class="required-mark" aria-hidden="true">*</span></label>
                            <input id="db_username" name="db_username" maxlength="190" value="{{ old('db_username') }}" required>
                            @error('db_username')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div class="span-2">
                            <label for="db_password">Database Password</label>
                            <div class="password-field">
                                <input id="db_password" name="db_password" type="password" maxlength="500" autocomplete="new-password">
                                <button class="visibility-toggle" type="button" data-field-label="database password" aria-label="Show database password" aria-controls="db_password" aria-pressed="false" title="Show database password">
                                    <svg class="eye-open" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                                    <svg class="eye-closed is-hidden" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3 21 21M10.6 6.1A12 12 0 0 1 12 6c6.5 0 10 6 10 6a14 14 0 0 1-3.2 3.7M6.2 6.7C3.5 8.4 2 12 2 12s3.5 6 10 6a11 11 0 0 0 4-.7M10 10a3 3 0 0 0 4 4"/></svg>
                                </button>
                            </div>
                            @error('db_password')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                    </div>
                    <div class="actions">
                        <a class="button secondary button-back" href="{{ route('install.show', ['step' => ($licenseStep ?? true) ? 'authority' : 'requirements']) }}" title="Back to the previous step"><svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>Back</a>
                        <button id="configuration-submit" class="button" type="submit" title="Test the database connection and continue">
                            <span class="button-spinner" aria-hidden="true" hidden></span>
                            <span class="button-label">Next</span>
                            <svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
                        </button>
                    </div>
                </form>
            @elseif($step === 'administrator')
                <div class="section-head">
                    <h2>Ready to install</h2>
                    <p class="muted">Create your admin account, then we will set up your site and licensed components.</p>
                </div>
                <form id="administrator-form" method="post" action="{{ route('install.finalize') }}">
                    @csrf
                    <div class="grid">
                        <div>
                            <label for="name">Full Name <span class="required-mark" aria-hidden="true">*</span></label>
                            <input id="name" name="name" maxlength="120" value="{{ old('name') }}" required>
                            @error('name')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <label for="email">Email Address <span class="required-mark" aria-hidden="true">*</span></label>
                            <input id="email" name="email" type="email" maxlength="190" value="{{ old('email', $state['license_email'] ?? '') }}" required>
                            @error('email')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <label for="password">Password <span class="required-mark" aria-hidden="true">*</span></label>
                            <div class="password-field">
                                <input id="password" name="password" type="password" minlength="6" maxlength="255" autocomplete="new-password" required>
                                <button class="visibility-toggle" type="button" data-field-label="password" aria-label="Show password" aria-controls="password" aria-pressed="false" title="Show password">
                                    <svg class="eye-open" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                                    <svg class="eye-closed is-hidden" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3 21 21M10.6 6.1A12 12 0 0 1 12 6c6.5 0 10 6 10 6a14 14 0 0 1-3.2 3.7M6.2 6.7C3.5 8.4 2 12 2 12s3.5 6 10 6a11 11 0 0 0 4-.7M10 10a3 3 0 0 0 4 4"/></svg>
                                </button>
                            </div>
                            @error('password')<p class="field-error">{{ $message }}</p>@enderror
                        </div>
                        <div>
                            <label for="password_confirmation">Confirm Password <span class="required-mark" aria-hidden="true">*</span></label>
                            <div class="password-field">
                                <input id="password_confirmation" name="password_confirmation" type="password" minlength="6" maxlength="255" autocomplete="new-password" required>
                                <button class="visibility-toggle" type="button" data-field-label="confirm password" aria-label="Show confirm password" aria-controls="password_confirmation" aria-pressed="false" title="Show confirm password">
                                    <svg class="eye-open" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                                    <svg class="eye-closed is-hidden" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3 21 21M10.6 6.1A12 12 0 0 1 12 6c6.5 0 10 6 10 6a14 14 0 0 1-3.2 3.7M6.2 6.7C3.5 8.4 2 12 2 12s3.5 6 10 6a11 11 0 0 0 4-.7M10 10a3 3 0 0 0 4 4"/></svg>
                                </button>
                            </div>
                        </div>
                    </div>
                    <p class="muted">Use at least 6 characters. Both password fields must match.</p>
                    <label class="demo-choice" for="include_demo_data">
                        <input id="include_demo_data" name="include_demo_data" type="checkbox" value="1" @checked(old('include_demo_data', false))>
                        <span>
                            <strong>Add sample data</strong>
                            <small>Adds example content and records so you can explore your site. Leave unchecked to start without sample data.</small>
                        </span>
                    </label>
                    @error('include_demo_data')<p class="field-error">{{ $message }}</p>@enderror
                    <div id="install-progress" class="install-progress" role="status" aria-live="polite" hidden>
                        <div class="install-progress-card">
                            <div class="install-progress-visual" aria-hidden="true">
                                <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="9" width="36" height="27" rx="5"/><path d="M17 41h14M24 36v5M16 22l5 5 11-11"/></svg>
                            </div>
                            <h2>Getting your workspace ready</h2>
                            <p>We’re setting up your account{{ $licensedComponents->isNotEmpty() ? ' and adding your store tools' : '' }}. This may take a few minutes.</p>
                            @if($licensedComponents->isNotEmpty())
                                <ul class="component-list" aria-label="Components included in this installation">
                                    @foreach($licensedComponents->take(4) as $component)
                                        <li>{{ ucwords(str_replace(['-', '_'], ' ', (string) ($component['slug'] ?? 'Component'))) }}</li>
                                    @endforeach
                                    @if($licensedComponents->count() > 4)
                                        <li>+{{ $licensedComponents->count() - 4 }} more</li>
                                    @endif
                                </ul>
                            @endif
                            <div class="install-progress-indicator"><span class="install-spinner" aria-hidden="true"></span>Setting things up…</div>
                            <div class="install-progress-track" aria-hidden="true"></div>
                            <p class="install-wait">Please keep this tab open. We’ll let you know when everything is ready.</p>
                        </div>
                    </div>
                    <div class="actions">
                        <a class="button secondary button-back" href="{{ route('install.show', ['step' => 'configuration']) }}" title="Back to database configuration"><svg class="nav-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>Back</a>
                        <button id="install-submit" class="button" type="submit">Install Application</button>
                    </div>
                </form>
            @elseif($step === 'complete')
                <div class="complete">
                    <div class="complete-hero">
                    <div class="complete-celebration" aria-hidden="true">
                        <span class="complete-firework"></span><span class="complete-firework"></span><span class="complete-firework"></span>
                        <span class="complete-spark"></span><span class="complete-spark"></span><span class="complete-spark"></span><span class="complete-spark"></span>
                    </div>
                    <div class="complete-visual" aria-hidden="true">
                        <div class="complete-icon"><svg viewBox="0 0 48 48" fill="none"><path d="M12 24l8 8 16-17" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
                    </div>
                    <h2>Installation completed!</h2>
                    <p class="lead">Your {{ $productName }} site is ready. Visit your website or sign in to the admin dashboard to get started.</p>

                    @if($administratorEmail || $administratorPassword)
                    <div class="admin-credentials">
                        <h3>Admin sign-in details</h3>
                        <dl>
                            <dt>Email</dt><dd>{{ $administratorEmail ?: 'Use the email you entered during setup' }}</dd>
                            <dt>Password</dt>
                            <dd>
                                @if($administratorPassword)
                                    <div class="password-field">
                                        <input id="completed_admin_password" type="password" value="{{ $administratorPassword }}" aria-label="Administrator password" autocomplete="off" readonly>
                                        <button class="visibility-toggle" type="button" data-field-label="administrator password" aria-label="Show administrator password" aria-controls="completed_admin_password" aria-pressed="false" title="Show administrator password">
                                            <svg class="eye-open" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                                            <svg class="eye-closed is-hidden" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3 21 21M10.6 6.1A12 12 0 0 1 12 6c6.5 0 10 6 10 6a14 14 0 0 1-3.2 3.7M6.2 6.7C3.5 8.4 2 12 2 12s3.5 6 10 6a11 11 0 0 0 4-.7M10 10a3 3 0 0 0 4 4"/></svg>
                                        </button>
                                    </div>
                                @else
                                    —
                                @endif
                            </dd>
                        </dl>
                        <p class="field-hint">The password is only available on the first visit after installation.</p>
                    </div>
                    @else
                    <div class="admin-credentials admin-credentials-compact">
                        <span class="admin-ready-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span>
                        <div><h3>Administrator account ready</h3><p>Sign in with the email and password you chose during setup.</p></div>
                    </div>
                    @endif

                    <div class="actions">
                        <a class="button secondary" href="{{ url('/') }}" target="_blank" rel="noopener noreferrer" title="Open your website in a new tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9M12 3c-2.5 2.5-3.7 5.5-3.7 9s1.2 6.5 3.7 9"/></svg>Visit Website</a>
                        <a class="button" href="{{ url('/admin/login') }}" target="_blank" rel="noopener noreferrer" title="Open administrator login in a new tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Admin Login</a>
                    </div>

                    </div>
                    <div class="completion-details">
                    @if($installedComponents->isNotEmpty())
                        <div class="component-summary completed">
                            <h3>Installed components</h3>
                            <p>Your licensed modules and add-ons are ready to use.</p>
                            <ul class="component-list">
                                @foreach($installedComponents as $component)
                                    <li><span aria-hidden="true">✓</span> {{ ucwords(str_replace(['-', '_'], ' ', (string) $component['slug'])) }} <small>{{ ($component['type'] ?? '') === 'addon' ? 'Add-on' : 'Module' }}</small></li>
                                @endforeach
                            </ul>
                        </div>
                    @endif
                    @if($skippedComponents->isNotEmpty())
                        <div class="component-summary completed">
                            <h3>Components not installed during setup</h3>
                            <p>Your core site is ready. Retry these later from Module Manager.</p>
                            <ul class="component-list">
                                @foreach($skippedComponents as $component)
                                    <li>{{ $component['name'] }} <small>{{ $component['reason'] }}</small></li>
                                @endforeach
                            </ul>
                        </div>
                    @endif

                    </div>
                </div>
            @endif
        </section>
    </div>
    </div>
</main>
@if(in_array($step, ['requirements', 'authority', 'configuration'], true))
    <script>
        document.querySelectorAll('.js-step-next').forEach((link) => {
            let navigating = false;
            const buttonLabel = link.querySelector('.button-label');
            const defaultLabel = buttonLabel.textContent;

            link.addEventListener('click', (event) => {
                if (link.classList.contains('disabled') || navigating) {
                    event.preventDefault();
                    return;
                }

                navigating = true;
                link.setAttribute('aria-disabled', 'true');
                link.querySelector('.button-spinner').hidden = false;
                buttonLabel.textContent = 'Opening...';
            });

            window.addEventListener('pageshow', (event) => {
                if (event.persisted) {
                    navigating = false;
                    link.removeAttribute('aria-disabled');
                    link.querySelector('.button-spinner').hidden = true;
                    buttonLabel.textContent = defaultLabel;
                }
            });
        });

        [
            ['authority-form', 'authority-submit', 'Verifying license...'],
            ['configuration-form', 'configuration-submit', 'Checking connection...'],
        ].forEach(([formId, buttonId, loadingLabel]) => {
            const form = document.getElementById(formId);
            const button = document.getElementById(buttonId);

            if (!form || !button) {
                return;
            }

            const label = button.querySelector('.button-label');
            const spinner = button.querySelector('.button-spinner');
            let submitting = false;

            form.addEventListener('submit', (event) => {
                if (submitting) {
                    event.preventDefault();
                    return;
                }

                if (!form.checkValidity()) {
                    return;
                }

                submitting = true;
                button.disabled = true;
                button.setAttribute('aria-busy', 'true');
                spinner.hidden = false;
                label.textContent = loadingLabel;
            });

            window.addEventListener('pageshow', (event) => {
                if (event.persisted && submitting) {
                    submitting = false;
                    button.disabled = false;
                    button.removeAttribute('aria-busy');
                    spinner.hidden = true;
                    label.textContent = 'Next';
                }
            });
        });
    </script>
@endif
@if($step === 'administrator')
    <script>
        (() => {
            const form = document.getElementById('administrator-form');
            const password = document.getElementById('password');
            const confirmation = document.getElementById('password_confirmation');
            const submit = document.getElementById('install-submit');
            const progress = document.getElementById('install-progress');
            let submitting = false;

            if (!form || !password || !confirmation || !submit) {
                return;
            }

            const validatePasswordConfirmation = () => {
                confirmation.setCustomValidity(
                    password.value === confirmation.value ? '' : 'Passwords do not match.',
                );
            };

            password.addEventListener('input', validatePasswordConfirmation);
            confirmation.addEventListener('input', validatePasswordConfirmation);

            form.addEventListener('submit', (event) => {
                if (submitting) {
                    event.preventDefault();
                    return;
                }

                validatePasswordConfirmation();

                if (!form.checkValidity()) {
                    event.preventDefault();
                    form.reportValidity();
                    return;
                }

                submitting = true;
                submit.disabled = true;
                submit.textContent = 'Finishing setup...';

                if (progress) {
                    progress.hidden = false;
                }
            });

            window.addEventListener('pageshow', (event) => {
                if (event.persisted && progress) {
                    submitting = false;
                    progress.hidden = true;
                    submit.disabled = false;
                    submit.textContent = 'Install Application';
                }
            });
        })();
    </script>
@endif
@if($step === 'authority')
    <script>
        const browserTimezone = document.getElementById('browser_timezone');
        const browserLanguage = document.getElementById('browser_language');

        if (browserTimezone && browserLanguage) {
            browserTimezone.value =
                Intl.DateTimeFormat().resolvedOptions().timeZone || '';
            browserLanguage.value = navigator.language || '';
        }

        const rateLimitNotice = document.getElementById('rate-limit-notice');
        const rateLimitCountdown = document.getElementById('rate-limit-countdown');
        const authoritySubmit = document.getElementById('authority-submit');
        const authoritySubmitLabel = authoritySubmit?.querySelector('.button-label');
        const retryAfter = @json($rateLimitSeconds);

        if (retryAfter > 0 && rateLimitCountdown && authoritySubmit) {
            const availableAt = Date.now() + retryAfter * 1000;
            const timer = window.setInterval(() => {
                const remaining = Math.max(
                    0,
                    Math.ceil((availableAt - Date.now()) / 1000),
                );

                rateLimitCountdown.textContent = String(remaining);
                authoritySubmitLabel.textContent =
                    remaining > 0
                        ? `Try again in ${remaining}s`
                        : 'Next';
                authoritySubmit.title =
                    remaining > 0
                        ? `Please wait ${remaining} seconds`
                        : 'Verify your license';
                authoritySubmit.disabled = remaining > 0;

                if (remaining === 0) {
                    window.clearInterval(timer);

                    if (rateLimitNotice) {
                        rateLimitNotice.textContent =
                            'You can now try verifying the license again.';
                    }
                }
            }, 250);
        }
    </script>
@endif
@if(in_array($step, ['authority', 'configuration', 'administrator', 'complete'], true))
    <script>
        document.querySelectorAll('.visibility-toggle').forEach((toggle) => {
            const input = document.getElementById(toggle.getAttribute('aria-controls'));

            if (!input) {
                return;
            }

            toggle.addEventListener('click', () => {
                const isVisible = input.type === 'password';
                const action = isVisible ? 'Hide' : 'Show';
                const label = `${action} ${toggle.dataset.fieldLabel}`;

                input.type = isVisible ? 'text' : 'password';
                toggle.setAttribute('aria-pressed', String(isVisible));
                toggle.setAttribute('aria-label', label);
                toggle.title = label;
                toggle.querySelector('.eye-open').classList.toggle('is-hidden', isVisible);
                toggle.querySelector('.eye-closed').classList.toggle('is-hidden', !isVisible);
            });
        });
    </script>
@endif
</body>
</html>
