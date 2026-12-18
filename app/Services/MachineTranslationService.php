<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use RuntimeException;

class MachineTranslationService
{
    private ?array $resolvedSettings = null;

    public function __construct(private ?array $overrideSettings = null)
    {
    }

    public function withSettings(array $settings): self
    {
        return new self($settings);
    }

    public function configured(): bool
    {
        return match ($this->provider()) {
            'google' => filled($this->setting('google.key')),
            'microsoft' => filled($this->setting('microsoft.key')),
            'deepl' => filled($this->setting('deepl.key')),
            'libretranslate' => filled($this->setting('libretranslate.url')),
            'mymemory' => true,
            default => false,
        };
    }

    public function provider(): string
    {
        return strtolower((string) $this->setting('provider', 'mymemory'));
    }

    public function translate(string $text, string $targetLocale, ?string $sourceLocale = null): string
    {
        return $this->translateBatch([$text], $targetLocale, $sourceLocale)[0] ?? $text;
    }

    public function translateBatch(array $texts, string $targetLocale, ?string $sourceLocale = null): array
    {
        $texts = array_values(array_filter($texts, fn ($text) => filled($text)));

        if (empty($texts)) {
            return [];
        }

        return match ($this->provider()) {
            'google' => $this->translateWithGoogle($texts, $targetLocale, $sourceLocale),
            'microsoft' => $this->translateWithMicrosoft($texts, $targetLocale, $sourceLocale),
            'deepl' => $this->translateWithDeepL($texts, $targetLocale, $sourceLocale),
            'libretranslate' => $this->translateWithLibreTranslate($texts, $targetLocale, $sourceLocale),
            'mymemory' => $this->translateWithMyMemory($texts, $targetLocale, $sourceLocale),
            default => throw new RuntimeException('Unsupported translation provider.'),
        };
    }

    public function normalizeLocale(string $locale): string
    {
        return match (strtolower($locale)) {
            'bd' => 'bn',
            'sa' => 'ar',
            'co' => 'es',
            default => strtolower(str_replace('_', '-', $locale)),
        };
    }

    private function translateWithGoogle(array $texts, string $targetLocale, ?string $sourceLocale): array
    {
        $key = $this->setting('google.key');

        if (! $key) {
            throw new RuntimeException('Google Translate API key is not configured.');
        }

        $payload = [
            'q' => $texts,
            'target' => $this->normalizeLocale($targetLocale),
            'format' => 'text',
            'key' => $key,
        ];

        if ($sourceLocale) {
            $payload['source'] = $this->normalizeLocale($sourceLocale);
        }

        $response = $this->http()
            ->post('https://translation.googleapis.com/language/translate/v2', $payload);

        $this->throwIfFailed($response, 'Google translation failed.');

        return collect($response->json('data.translations', []))
            ->map(fn ($item) => $this->decode($item['translatedText'] ?? ''))
            ->all();
    }

    private function translateWithMicrosoft(array $texts, string $targetLocale, ?string $sourceLocale): array
    {
        $key = $this->setting('microsoft.key');
        $region = $this->setting('microsoft.region');
        $endpoint = rtrim($this->setting('microsoft.endpoint', 'https://api.cognitive.microsofttranslator.com'), '/');

        if (! $key) {
            throw new RuntimeException('Microsoft Translator API key is not configured.');
        }

        $query = [
            'api-version' => '3.0',
            'to' => $this->normalizeLocale($targetLocale),
        ];

        if ($sourceLocale) {
            $query['from'] = $this->normalizeLocale($sourceLocale);
        }

        $headers = [
            'Ocp-Apim-Subscription-Key' => $key,
            'Content-Type' => 'application/json',
            'X-ClientTraceId' => (string) Str::uuid(),
        ];

        if ($region) {
            $headers['Ocp-Apim-Subscription-Region'] = $region;
        }

        $response = $this->http()
            ->withHeaders($headers)
            ->post($endpoint . '/translate?' . http_build_query($query), collect($texts)->map(fn ($text) => ['Text' => $text])->all());

        $this->throwIfFailed($response, 'Microsoft translation failed.');

        return collect($response->json())
            ->map(fn ($item) => $this->decode($item['translations'][0]['text'] ?? ''))
            ->all();
    }

    private function translateWithDeepL(array $texts, string $targetLocale, ?string $sourceLocale): array
    {
        $key = $this->setting('deepl.key');
        $endpoint = rtrim($this->setting('deepl.endpoint', 'https://api-free.deepl.com/v2'), '/');

        if (! $key) {
            throw new RuntimeException('DeepL API key is not configured.');
        }

        $payload = [
            'auth_key' => $key,
            'text' => $texts,
            'target_lang' => strtoupper($this->normalizeLocale($targetLocale)),
        ];

        if ($sourceLocale) {
            $payload['source_lang'] = strtoupper($this->normalizeLocale($sourceLocale));
        }

        $response = $this->http()->asForm()->post($endpoint . '/translate', $payload);

        $this->throwIfFailed($response, 'DeepL translation failed.');

        return collect($response->json('translations', []))
            ->map(fn ($item) => $this->decode($item['text'] ?? ''))
            ->all();
    }

    private function translateWithLibreTranslate(array $texts, string $targetLocale, ?string $sourceLocale): array
    {
        $url = rtrim((string) $this->setting('libretranslate.url'), '/');

        if (! $url) {
            throw new RuntimeException('LibreTranslate URL is not configured.');
        }

        return collect($texts)
            ->map(function ($text) use ($url, $targetLocale, $sourceLocale) {
                $payload = [
                    'q' => $text,
                    'source' => $sourceLocale ? $this->normalizeLocale($sourceLocale) : 'auto',
                    'target' => $this->normalizeLocale($targetLocale),
                    'format' => 'text',
                ];

                if ($this->setting('libretranslate.key')) {
                    $payload['api_key'] = $this->setting('libretranslate.key');
                }

                $response = $this->http()->asForm()->post($url . '/translate', $payload);

                if ($this->isLibreTranslateApiKeyRequired($response)) {
                    throw new RuntimeException(
                        'This LibreTranslate server requires an API key. Add the API key in provider settings or use your own LibreTranslate server URL.'
                    );
                }

                $this->throwIfFailed($response, 'LibreTranslate translation failed.');

                return $this->decode($response->json('translatedText', $text));
            })
            ->all();
    }

    private function translateWithMyMemory(array $texts, string $targetLocale, ?string $sourceLocale): array
    {
        $source = $this->normalizeLocale($sourceLocale ?: 'en');
        $target = $this->normalizeLocale($targetLocale);

        return collect($texts)
            ->map(function ($text) use ($source, $target) {
                $query = [
                    'q' => $text,
                    'langpair' => "{$source}|{$target}",
                ];

                $hasPrivateCredentials = filled($this->setting('mymemory.email')) || filled($this->setting('mymemory.key'));

                if ($this->setting('mymemory.email')) {
                    $query['de'] = $this->setting('mymemory.email');
                }

                if ($this->setting('mymemory.key')) {
                    $query['key'] = $this->setting('mymemory.key');
                }

                $response = $this->http(20)->get('https://api.mymemory.translated.net/get', $query);

                if ($hasPrivateCredentials && $this->isMyMemoryAuthenticationFailure($response)) {
                    $response = $this->http(20)->get('https://api.mymemory.translated.net/get', [
                        'q' => $text,
                        'langpair' => "{$source}|{$target}",
                    ]);
                }

                $this->throwIfFailed($response, 'MyMemory translation failed.');

                if ($this->isMyMemoryAuthenticationFailure($response)) {
                    throw new RuntimeException($this->myMemoryErrorMessage($response));
                }

                return $this->decode($response->json('responseData.translatedText', $text));
            })
            ->all();
    }

    private function throwIfFailed($response, string $fallbackMessage): void
    {
        if (! $response->failed()) {
            return;
        }

        throw new RuntimeException(
            $response->json('error.message')
            ?: $response->json('message')
            ?: $response->json('error')
            ?: $fallbackMessage
        );
    }

    private function decode(string $text): string
    {
        return html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }

    private function isMyMemoryAuthenticationFailure($response): bool
    {
        $message = strtoupper($this->myMemoryErrorMessage($response));

        return str_contains($message, 'AUTHENTICATION FAILURE');
    }

    private function isLibreTranslateApiKeyRequired($response): bool
    {
        $message = strtolower((string) (
            $response->json('error')
            ?: $response->json('message')
            ?: $response->body()
        ));

        return str_contains($message, 'portal.libretranslate.com')
            || str_contains($message, 'api key');
    }

    private function myMemoryErrorMessage($response): string
    {
        return (string) (
            $response->json('responseDetails')
            ?: $response->json('responseData.translatedText')
            ?: $response->json('message')
            ?: ''
        );
    }

    private function setting(string $key, mixed $default = null): mixed
    {
        return data_get($this->settings(), $key, $default);
    }

    private function http(int $timeout = 30)
    {
        return Http::acceptJson()
            ->connectTimeout(8)
            ->timeout($timeout)
            ->retry(2, 250, throw: false);
    }

    private function settings(): array
    {
        if ($this->resolvedSettings !== null) {
            return $this->resolvedSettings;
        }

        $defaultSettings = $this->defaultSettings();
        $savedSettings = site_settings('translation_settings', [], null, true);

        if (! is_array($savedSettings)) {
            return $this->resolvedSettings = $defaultSettings;
        }

        $settings = array_replace_recursive($defaultSettings, $this->decryptSavedSecrets($savedSettings));

        if (is_array($this->overrideSettings)) {
            $settings = array_replace_recursive($settings, $this->overrideSettings);
        }

        return $this->resolvedSettings = $settings;
    }

    private function defaultSettings(): array
    {
        return [
            'provider' => 'mymemory',
            'google' => [
                'key' => null,
            ],
            'microsoft' => [
                'key' => null,
                'region' => null,
                'endpoint' => 'https://api.cognitive.microsofttranslator.com',
            ],
            'deepl' => [
                'key' => null,
                'endpoint' => 'https://api-free.deepl.com/v2',
            ],
            'libretranslate' => [
                'url' => 'https://libretranslate.com',
                'key' => null,
            ],
            'mymemory' => [
                'email' => null,
                'key' => null,
            ],
        ];
    }

    private function decryptSavedSecrets(array $settings): array
    {
        foreach ($this->secretPaths() as $path) {
            $value = data_get($settings, $path);

            if (! filled($value)) {
                continue;
            }

            try {
                data_set($settings, $path, Crypt::decryptString($value));
            } catch (\Throwable) {
                data_set($settings, $path, null);
            }
        }

        return $settings;
    }

    private function secretPaths(): array
    {
        return [
            'google.key',
            'microsoft.key',
            'deepl.key',
            'libretranslate.key',
            'mymemory.key',
        ];
    }
}
