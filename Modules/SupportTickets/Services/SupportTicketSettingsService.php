<?php

namespace Modules\SupportTickets\Services;

use App\Models\InstalledPackage;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Throwable;

class SupportTicketSettingsService
{
    private ?array $settings = null;

    public function all(): array
    {
        if ($this->settings !== null) {
            return $this->settings;
        }

        $module = InstalledPackage::query()
            ->where('slug', 'support-tickets')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->first(['settings']);

        return $this->settings = $this->normalize(is_array($module?->settings) ? $module->settings : []);
    }

    public function defaults(): array
    {
        $path = base_path('Modules/SupportTickets/Config/settings.php');

        return is_file($path) ? require $path : [];
    }

    public function normalize(array $settings): array
    {
        $normalized = [];

        foreach ($this->defaults() as $section => $defaults) {
            $values = is_array($settings[$section] ?? null) ? $settings[$section] : [];
            $normalized[$section] = array_replace($defaults, array_intersect_key($values, $defaults));
        }

        return $normalized;
    }

    public function value(string $key, mixed $default = null): mixed
    {
        $value = $this->all();

        foreach (explode('.', $key) as $segment) {
            if (! is_array($value) || ! array_key_exists($segment, $value)) {
                return $default;
            }
            $value = $value[$segment];
        }

        return $value;
    }

    public function update(
        InstalledPackage $module,
        array $settings,
        ?UploadedFile $avatar = null,
        bool $removeAvatar = false,
    ): array {
        $current = $this->normalize(is_array($module->settings) ? $module->settings : []);
        $normalized = $this->normalize($settings);
        $oldPath = $current['customer_portal']['support_avatar_path'] ?? null;
        $newPath = null;

        $normalized['customer_portal']['support_avatar_path'] = $oldPath;

        if ($avatar) {
            $newPath = $avatar->store('support-tickets/customer-portal', 'public');
            $normalized['customer_portal']['support_avatar_path'] = $newPath;
        } elseif ($removeAvatar) {
            $normalized['customer_portal']['support_avatar_path'] = null;
        }

        try {
            $module->update(['settings' => $normalized]);
        } catch (Throwable $exception) {
            if ($newPath) {
                Storage::disk('public')->delete($newPath);
            }

            throw $exception;
        }

        $savedPath = $normalized['customer_portal']['support_avatar_path'] ?? null;
        if ($oldPath && $oldPath !== $savedPath) {
            Storage::disk('public')->delete($oldPath);
        }

        $this->settings = $normalized;

        return $normalized;
    }

    public function forAdmin(?array $settings = null): array
    {
        $settings = $settings ? $this->normalize($settings) : $this->all();
        $path = $settings['customer_portal']['support_avatar_path'] ?? null;
        unset($settings['customer_portal']['support_avatar_path']);
        $settings['customer_portal']['support_avatar_url'] = $this->avatarUrl($path);

        return $settings;
    }

    public function customerIdentity(?User $agent = null): array
    {
        $showAgentName = (bool) $this->value('customer_portal.show_agent_name', false);
        $supportName = trim((string) $this->value('customer_portal.support_name', 'Support Team'));
        $avatarPath = $this->value('customer_portal.support_avatar_path');

        return [
            'name' => $showAgentName && filled($agent?->name)
                ? $agent->name
                : ($supportName ?: 'Support Team'),
            'avatar_url' => $showAgentName && filled($agent?->photo_url)
                ? $agent->photo_url
                : $this->avatarUrl(is_string($avatarPath) ? $avatarPath : null),
        ];
    }

    private function avatarUrl(?string $path): ?string
    {
        return filled($path) ? Storage::disk('public')->url($path) : null;
    }
}
