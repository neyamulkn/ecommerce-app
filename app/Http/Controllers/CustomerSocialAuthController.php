<?php

namespace App\Http\Controllers;

use App\Services\CustomerPortal\CustomerAccountService;
use App\Services\CustomerPortalSettingsService;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class CustomerSocialAuthController extends Controller
{
    public function __construct(
        private readonly CustomerPortalSettingsService $settings,
        private readonly CustomerAccountService $accounts,
    ) {}

    public function redirect(Request $request, string $provider): RedirectResponse
    {
        $this->ensureProviderAvailable($provider);

        $state = Str::random(64);
        $request->session()->put("customer_oauth_state.{$provider}", $state);

        return redirect()->away($this->authorizationUrl($provider, $state));
    }

    public function callback(Request $request, string $provider): RedirectResponse
    {
        try {
            $this->ensureProviderAvailable($provider);
            $expectedState = (string) $request->session()->pull("customer_oauth_state.{$provider}", '');
            $providedState = (string) $request->query('state', '');

            if ($expectedState === '' || ! hash_equals($expectedState, $providedState)) {
                throw new RuntimeException('The social login session expired. Please try again.');
            }

            if ($request->filled('error')) {
                throw new RuntimeException('Social login was cancelled.');
            }

            $profile = $this->profile($provider, (string) $request->query('code'));
            $user = $this->accounts->resolveSocialAccount(
                $provider,
                $profile['id'],
                $profile['email'],
                $profile['name'],
                $profile['photo'],
            );

            if ($user->status !== 'active') {
                return redirect($this->settings->requiresAdminApproval()
                    ? '/login?approval_pending=1'
                    : '/login?account_inactive=1');
            }

            $code = Str::random(64);
            Cache::put("customer_social_login:{$code}", $user->getKey(), now()->addMinutes(2));

            return redirect('/login?social_code='.urlencode($code));
        } catch (Throwable $exception) {
            report($exception);

            return redirect('/login?social_error=1');
        }
    }

    private function ensureProviderAvailable(string $provider): void
    {
        abort_unless(
            in_array($provider, ['google', 'facebook'], true)
                && (bool) data_get($this->settings->all(), 'authentication.social_login.enabled', false)
                && (bool) data_get($this->settings->all(), "authentication.social_login.providers.{$provider}", false)
                && $this->settings->socialProviderConfigured($provider),
            404,
        );
    }

    private function authorizationUrl(string $provider, string $state): string
    {
        $config = $this->settings->socialProviderRuntimeConfig($provider);
        $baseUrl = $provider === 'google'
            ? 'https://accounts.google.com/o/oauth2/v2/auth'
            : 'https://www.facebook.com/dialog/oauth';
        $scope = $provider === 'google' ? 'openid email profile' : 'email public_profile';

        return $baseUrl.'?'.http_build_query([
            'client_id' => $config['client_id'],
            'redirect_uri' => $config['redirect'],
            'response_type' => 'code',
            'scope' => $scope,
            'state' => $state,
        ]);
    }

    private function profile(string $provider, string $code): array
    {
        if ($code === '') {
            throw new RuntimeException('The social provider did not return an authorization code.');
        }

        $config = $this->settings->socialProviderRuntimeConfig($provider);
        $tokenUrl = $provider === 'google'
            ? 'https://oauth2.googleapis.com/token'
            : 'https://graph.facebook.com/oauth/access_token';
        $token = $this->http()->asForm()->post($tokenUrl, [
            'client_id' => $config['client_id'],
            'client_secret' => $config['client_secret'],
            'redirect_uri' => $config['redirect'],
            'grant_type' => 'authorization_code',
            'code' => $code,
        ])->throw()->json('access_token');

        if (! is_string($token) || $token === '') {
            throw new RuntimeException('The social provider did not return an access token.');
        }

        $response = $provider === 'google'
            ? $this->http()->withToken($token)->get('https://openidconnect.googleapis.com/v1/userinfo')
            : $this->http()->get('https://graph.facebook.com/me', [
                'fields' => 'id,name,email',
                'access_token' => $token,
            ]);
        $profile = $response->throw()->json();
        $providerUserId = (string) ($profile['sub'] ?? $profile['id'] ?? '');
        $email = strtolower(trim((string) ($profile['email'] ?? '')));

        if ($providerUserId === '') {
            throw new RuntimeException('The social provider did not return an account identifier.');
        }

        if ($email === '') {
            throw new RuntimeException('The social provider did not share an email address.');
        }

        if ($provider === 'google' && ! filter_var($profile['email_verified'] ?? false, FILTER_VALIDATE_BOOL)) {
            throw new RuntimeException('Google did not confirm this email address.');
        }

        return [
            'id' => $providerUserId,
            'email' => $email,
            'name' => trim((string) ($profile['name'] ?? 'Customer')),
            'photo' => $provider === 'google' ? (string) ($profile['picture'] ?? '') : '',
        ];
    }

    private function http(): PendingRequest
    {
        return Http::acceptJson()->timeout(15)->retry(2, 200);
    }
}
