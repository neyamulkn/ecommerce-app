const providerLabels = {
    facebook: "Facebook",
    google: "Google",
};

export default function SocialLoginButtons({ socialLogin, showDivider = true }) {
    const providers = Object.entries(socialLogin?.providers || {}).filter(
        ([, provider]) => socialLogin?.enabled && provider?.enabled && provider?.configured
    );

    if (!providers.length) return null;

    return (
        <div className="space-y-4">
            {showDivider ? (
                <div className="flex items-center gap-3 text-xs font-semibold text-slate-400">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span>Or continue with</span>
                    <span className="h-px flex-1 bg-slate-200" />
                </div>
            ) : null}
            <div
                className={`grid gap-3 ${providers.length > 1 ? "grid-cols-2" : "mx-auto max-w-xs grid-cols-1"}`}
            >
                {providers.map(([provider]) => {
                    const label = providerLabels[provider] || provider;
                    return (
                        <a
                            key={provider}
                            href={`/auth/customer/${provider}/redirect`}
                            aria-label={`Continue with ${label}`}
                            className="inline-flex h-11 min-w-0 items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                        >
                            <ProviderIcon provider={provider} />
                            <span className="truncate">{label}</span>
                        </a>
                    );
                })}
            </div>
        </div>
    );
}

export function hasConfiguredSocialProviders(socialLogin) {
    return Object.values(socialLogin?.providers || {}).some(
        (provider) => socialLogin?.enabled && provider?.enabled && provider?.configured
    );
}

function ProviderIcon({ provider }) {
    if (provider === "google") {
        return (
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.53v2.93h3.89c2.28-2.1 3.53-5.19 3.53-8.7Z"
                />
                <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.89-3.02c-1.08.72-2.46 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.25v3.11A12 12 0 0 0 12 24Z"
                />
                <path
                    fill="#FBBC05"
                    d="M5.27 14.27A7.21 7.21 0 0 1 4.9 12c0-.79.14-1.55.37-2.27V6.62H1.25A12 12 0 0 0 0 12c0 1.93.46 3.75 1.25 5.38l4.02-3.11Z"
                />
                <path
                    fill="#EA4335"
                    d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.54 11.54 0 0 0 12 0 12 12 0 0 0 1.25 6.62l4.02 3.11C6.22 6.89 8.87 4.77 12 4.77Z"
                />
            </svg>
        );
    }

    if (provider === "facebook") {
        return (
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="12" fill="#1877F2" />
                <path
                    fill="#fff"
                    d="M16.67 12.69h-2.92V21h-3.46v-8.31H8.65V9.75h1.64V7.86c0-2.7 1.22-4.31 4.45-4.31.63 0 1.72.12 2.16.25v2.67a7.82 7.82 0 0 0-1.15-.07c-1.3 0-2 .49-2 1.78v1.57h3.05l-.13 2.94Z"
                />
            </svg>
        );
    }

    return (
        <span
            className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-black uppercase text-slate-700"
            aria-hidden="true"
        >
            {provider.slice(0, 1)}
        </span>
    );
}
