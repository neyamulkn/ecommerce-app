<?php

namespace App\Services\Communication;

use App\Models\CommunicationAccount;
use App\Services\CommunicationAccountService;
use Closure;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

/**
 * Sends email and SMS through the workspace's accounts. When an account fails, the next
 * healthy account of the channel is tried, so one provider outage does not stop delivery.
 */
class CommunicationSender
{
    public function __construct(
        private readonly CommunicationAccountService $accounts,
        private readonly CommunicationProviderRegistry $providers,
    ) {}

    /** @return Collection<int, CommunicationAccount> */
    public function candidates(string $channel, string $usage = 'transactional', ?int $preferredId = null, bool $locked = false): Collection
    {
        return $this->accounts->failoverCandidates($channel, $usage, $preferredId, $locked);
    }

    /**
     * @param  iterable<CommunicationAccount>  $accounts  tried in order
     * @return array{account: CommunicationAccount, message_id: ?string}
     */
    public function sms(iterable $accounts, string $to, string $message): array
    {
        return $this->firstSuccessful($accounts, fn (CommunicationAccount $account): array => [
            'account' => $account,
            'message_id' => $this->providers->sms($account->provider)->send($this->accounts->runtimeConfig($account), $to, $message),
        ]) ?? throw new RuntimeException('No SMS sender is configured.');
    }

    /**
     * Sends with the first account that works. With no account (or when every account fails
     * and $serverFallback is on), the server's .env mailer is used when one is configured.
     *
     * @param  iterable<CommunicationAccount>  $accounts  tried in order
     * @param  Closure(mixed): void  $compose  sets recipients, subject, attachments and headers
     * @return ?CommunicationAccount the account that sent it, null for the server mailer
     */
    public function email(iterable $accounts, string $html, Closure $compose, bool $serverFallback = true): ?CommunicationAccount
    {
        $accounts = collect($accounts)->values();
        $sendWithServer = function () use ($html, $compose): void {
            Mail::mailer((string) config('mail.default'))->html($html, $compose);
        };

        if ($accounts->isEmpty()) {
            throw_unless($this->accounts->hasDefaultMailConfig(), new RuntimeException('No email sender is configured.'));
            $sendWithServer();

            return null;
        }

        try {
            return $this->firstSuccessful($accounts, function (CommunicationAccount $account) use ($html, $compose): CommunicationAccount {
                Mail::mailer($this->accounts->configureEmailMailer($account))->html($html, function ($message) use ($compose, $account): void {
                    $compose($message);
                    $this->accounts->applySender($message, $account);
                });

                return $account;
            });
        } catch (Throwable $exception) {
            if (! $serverFallback || ! $this->accounts->hasDefaultMailConfig()) {
                throw $exception;
            }

            Log::warning('Every email account failed; sending with the server mailer.', ['error' => $exception->getMessage()]);
            $sendWithServer();

            return null;
        }
    }

    /** @return array{account: CommunicationAccount, message_id: ?string} */
    public function transactionalSms(string $to, string $message): array
    {
        $accounts = $this->candidates('sms');
        throw_if($accounts->isEmpty(), new RuntimeException('No transactional SMS sender is configured.'));

        return $this->sms($accounts, $to, $message);
    }

    public function transactionalEmail(string|array $to, string $subject, string $html): ?CommunicationAccount
    {
        return $this->email($this->candidates('email'), $html, fn ($message) => $message->to($to)->subject($subject));
    }

    /**
     * Runs $send with each account until one succeeds. The last failure is rethrown when none
     * does, so the caller's retry rules (retryable vs final) still apply.
     */
    private function firstSuccessful(iterable $accounts, Closure $send): mixed
    {
        $lastError = null;

        foreach ($accounts as $account) {
            try {
                return $send($account);
            } catch (Throwable $exception) {
                $lastError = $exception;
                Log::warning('Communication account failed; trying the next one.', [
                    'account_id' => $account->id,
                    'channel' => $account->channel,
                    'provider' => $account->provider,
                    'error' => mb_substr($exception->getMessage(), 0, 500),
                ]);
            }
        }

        if ($lastError) {
            throw $lastError;
        }

        return null;
    }
}
