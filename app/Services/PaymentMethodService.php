<?php

namespace App\Services;

use App\Models\PaymentMethod;
use App\Services\Payment\PaymentGateways;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PaymentMethodService
{
    public function list(?string $usage = null, bool $activeOnly = false): Collection
    {
        return PaymentMethod::query()
            ->when($activeOnly, fn ($query) => $query->where('is_active', true))
            ->when($usage, fn ($query) => $query->availableFor($usage))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    public function create(array $data, ?int $userId): PaymentMethod
    {
        $checkoutEnabled = (bool) ($data['is_checkout_enabled'] ?? false);
        $this->ensureCheckoutAvailabilityIsValid($data['direction'], $checkoutEnabled);

        return PaymentMethod::query()->create([
            'key' => $this->uniqueKey($data['name']),
            'name' => trim($data['name']),
            'logo' => $data['logo'] ?? null,
            'direction' => $data['direction'],
            'is_system' => false,
            'is_active' => true,
            'is_checkout_enabled' => $checkoutEnabled,
            'sort_order' => ((int) PaymentMethod::query()->max('sort_order')) + 1,
            'configuration' => $this->checkoutConfiguration($data['name'], $data),
            'created_by' => $userId,
            'updated_by' => $userId,
        ]);
    }

    /** The payment method of an online gateway add-on. Safe to call again: the shop's own choices stay. */
    public function ensureGateway(string $key, string $name, string $settingsPath): PaymentMethod
    {
        $method = PaymentMethod::withTrashed()->firstOrNew(['key' => $key]);
        if (! $method->exists) {
            $method->fill([
                'direction' => 'receive',
                'is_active' => true,
                'is_checkout_enabled' => true,
                'sort_order' => ((int) PaymentMethod::query()->max('sort_order')) + 1,
            ]);
        }
        $method->fill([
            'name' => $name,
            'is_system' => true,
            'configuration' => [...($method->configuration ?? []), 'type' => PaymentGateways::METHOD_TYPE, 'settings_path' => $settingsPath],
        ])->save();
        if ($method->trashed()) {
            $method->restore();
        }

        return $method;
    }

    public function update(PaymentMethod $paymentMethod, array $data, ?int $userId): PaymentMethod
    {
        return DB::transaction(function () use ($paymentMethod, $data, $userId): PaymentMethod {
            $paymentMethod->refresh();
            $nextActive = $data['is_active'] ?? $paymentMethod->is_active;
            $nextDirection = $data['direction'] ?? $paymentMethod->direction;
            $nextCheckoutEnabled = (bool) ($data['is_checkout_enabled'] ?? $paymentMethod->is_checkout_enabled);
            $this->ensureCheckoutAvailabilityIsValid($nextDirection, $nextCheckoutEnabled);
            $this->ensureAvailabilityChangeIsSafe($paymentMethod, $nextActive, $nextDirection);

            if ($paymentMethod->is_system) {
                $paymentMethod->update([
                    'is_active' => $nextActive,
                    'logo' => array_key_exists('logo', $data) ? $data['logo'] : $paymentMethod->logo,
                    'direction' => $nextDirection,
                    'is_checkout_enabled' => $nextCheckoutEnabled,
                    'configuration' => $this->checkoutConfiguration(
                        $paymentMethod->name,
                        $data,
                        $paymentMethod->configuration ?? [],
                    ),
                    'updated_by' => $userId,
                ]);

                return $paymentMethod->refresh();
            }

            $paymentMethod->update([
                'name' => trim($data['name']),
                'logo' => array_key_exists('logo', $data) ? $data['logo'] : $paymentMethod->logo,
                'direction' => $nextDirection,
                'is_active' => $nextActive,
                'is_checkout_enabled' => $nextCheckoutEnabled,
                'configuration' => $this->checkoutConfiguration(
                    $data['name'],
                    $data,
                    $paymentMethod->configuration ?? [],
                ),
                'updated_by' => $userId,
            ]);

            return $paymentMethod->refresh();
        });
    }

    public function delete(PaymentMethod $paymentMethod): void
    {
        if ($paymentMethod->is_system) {
            throw ValidationException::withMessages([
                'payment_method' => 'Built-in payment methods cannot be deleted. Deactivate the method instead.',
            ]);
        }

        if ($this->isUsed($paymentMethod->key)) {
            throw ValidationException::withMessages([
                'payment_method' => 'This payment method is already in use. Deactivate it instead of deleting it.',
            ]);
        }

        $this->ensureAvailabilityChangeIsSafe($paymentMethod, false, $paymentMethod->direction);

        $paymentMethod->delete();
    }

    public function reorder(array $ids, ?int $userId): void
    {
        $existingIds = PaymentMethod::query()->orderBy('id')->pluck('id')->all();
        $submittedIds = collect($ids)->map(fn ($id) => (int) $id)->sort()->values()->all();

        if ($submittedIds !== collect($existingIds)->sort()->values()->all()) {
            throw ValidationException::withMessages([
                'items' => 'The payment method order is incomplete. Refresh the page and try again.',
            ]);
        }

        DB::transaction(function () use ($ids, $userId): void {
            foreach ($ids as $index => $id) {
                PaymentMethod::query()->whereKey($id)->update([
                    'sort_order' => $index + 1,
                    'updated_by' => $userId,
                ]);
            }
        });
    }

    private function uniqueKey(string $name): string
    {
        $base = Str::slug(trim($name), '_') ?: 'payment_method';
        $candidate = $base;
        $suffix = 2;

        while (PaymentMethod::withTrashed()->where('key', $candidate)->exists()) {
            $candidate = "{$base}_{$suffix}";
            $suffix++;
        }

        return $candidate;
    }

    private function inferType(string $name): string
    {
        $name = Str::lower($name);

        return match (true) {
            str_contains($name, 'cash') => 'cash',
            str_contains($name, 'bank'), str_contains($name, 'transfer'), str_contains($name, 'deposit') => 'bank',
            str_contains($name, 'mobile wallet'), str_contains($name, 'mobile banking'), str_contains($name, 'mobile money'),
            str_contains($name, 'bkash'), str_contains($name, 'nagad'), str_contains($name, 'rocket'),
            str_contains($name, 'm-pesa'), str_contains($name, 'mpesa'), str_contains($name, 'wallet') => 'mobile_wallet',
            str_contains($name, 'card'), str_contains($name, 'visa'), str_contains($name, 'mastercard') => 'card',
            str_contains($name, 'cheque'), str_contains($name, 'check') => 'cheque',
            default => 'other',
        };
    }

    private function isUsed(string $key): bool
    {
        $references = [
            ['payment_transactions', 'method'],
            ['ecommerce_orders', 'payment_method'],
            ['hrm_employees', 'salary_payment_method'],
        ];

        return collect($references)->contains(function (array $reference) use ($key): bool {
            [$table, $column] = $reference;

            return Schema::hasTable($table)
                && Schema::hasColumn($table, $column)
                && DB::table($table)->where($column, $key)->exists();
        });
    }

    private function ensureAvailabilityChangeIsSafe(PaymentMethod $paymentMethod, bool $nextActive, string $nextDirection): void
    {
        foreach (['receive', 'pay'] as $usage) {
            $usageLabel = $usage === 'receive' ? 'Receive Payment' : 'Make Payment';
            $currentlySupports = $paymentMethod->is_active && $this->supportsDirection($paymentMethod->direction, $usage);
            $willSupport = $nextActive && $this->supportsDirection($nextDirection, $usage);

            if (! $currentlySupports || $willSupport) {
                continue;
            }

            $hasAlternative = PaymentMethod::query()
                ->where('id', '!=', $paymentMethod->id)
                ->where('is_active', true)
                ->availableFor($usage)
                ->exists();

            if (! $hasAlternative) {
                throw ValidationException::withMessages([
                    'direction' => "At least one active {$usageLabel} method is required.",
                ]);
            }
        }
    }

    private function supportsDirection(string $direction, string $usage): bool
    {
        return $direction === 'both' || $direction === $usage;
    }

    private function ensureCheckoutAvailabilityIsValid(string $direction, bool $checkoutEnabled): void
    {
        if ($checkoutEnabled && $direction === 'pay') {
            throw ValidationException::withMessages([
                'is_checkout_enabled' => 'A Make Payment method cannot be shown at customer checkout.',
            ]);
        }
    }

    private function checkoutConfiguration(string $name, array $data, array $existing = []): array
    {
        // The gateway confirms the payment itself, so there is nothing to explain or to check by hand.
        if (($existing['type'] ?? null) === PaymentGateways::METHOD_TYPE) {
            return $existing;
        }

        $instructions = array_key_exists('checkout_instructions', $data)
            ? $data['checkout_instructions']
            : ($existing['checkout_instructions'] ?? null);

        return [
            ...$existing,
            'type' => $this->inferType($name),
            'checkout_instructions' => filled($instructions)
                ? trim((string) $instructions)
                : null,
            'requires_checkout_reference' => (bool) ($data['requires_checkout_reference']
                ?? $existing['requires_checkout_reference']
                ?? false),
            'allows_checkout_proof' => (bool) ($data['allows_checkout_proof']
                ?? $existing['allows_checkout_proof']
                ?? false),
        ];
    }
}
