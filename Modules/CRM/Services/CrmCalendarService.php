<?php

namespace Modules\CRM\Services;

use App\Contracts\CalendarEventProvider;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Container\Container;
use Illuminate\Support\Str;
use Throwable;

class CrmCalendarService
{
    public function __construct(
        private readonly Container $container,
        private readonly CrmDashboardService $dashboard
    ) {}

    public function month(User $viewer, string $month): array
    {
        $monthStart = CarbonImmutable::createFromFormat('!Y-m', $month, business_timezone());
        $rangeStart = $monthStart->startOfWeek(CarbonInterface::SUNDAY);
        $rangeEnd = $rangeStart->addDays(41)->endOfDay();
        $core = $this->dashboard->calendar($viewer, $month);
        $types = $this->coreTypes();
        $events = $this->coreEvents($core);

        foreach ($this->container->tagged(CalendarEventProvider::TAG) as $provider) {
            if (! $provider instanceof CalendarEventProvider) {
                continue;
            }

            try {
                $bundle = $provider->provide($viewer, $rangeStart, $rangeEnd);
                $types = [...$types, ...(array) ($bundle['types'] ?? [])];
                $events = [...$events, ...(array) ($bundle['events'] ?? [])];
            } catch (Throwable $exception) {
                report($exception);
            }
        }

        $types = collect($types)
            ->filter(fn (mixed $type): bool => is_array($type) && filled($type['key'] ?? null) && filled($type['label'] ?? null))
            ->unique('key')
            ->values()
            ->all();
        $typeKeys = collect($types)->pluck('key');
        $events = collect($events)
            ->filter(fn (mixed $event): bool => is_array($event)
                && filled($event['key'] ?? null)
                && filled($event['title'] ?? null)
                && filled($event['at'] ?? null)
                && $typeKeys->contains($event['type_key'] ?? null))
            ->sortBy(fn (array $event): string => $event['at'].' '.$event['key'])
            ->values()
            ->all();

        return [
            'event_types' => $types,
            'events' => $events,
            'period' => [
                'from' => $rangeStart->toDateString(),
                'to' => $rangeEnd->toDateString(),
            ],
        ];
    }

    private function coreTypes(): array
    {
        return [
            ['key' => 'follow-up', 'label' => 'Follow-ups', 'tone' => 'amber'],
            ['key' => 'meeting', 'label' => 'Meetings', 'tone' => 'sky'],
        ];
    }

    private function coreEvents(array $calendar): array
    {
        return collect([
            'follow-up' => $calendar['follow_ups'] ?? [],
            'meeting' => $calendar['meetings'] ?? [],
        ])->flatMap(fn (array $rows, string $type): array => collect($rows)
            ->map(fn (array $row): array => $this->coreEvent($row, $type))
            ->all())
            ->values()
            ->all();
    }

    private function coreEvent(array $row, string $type): array
    {
        $related = $row['related'] ?? null;
        $label = $type === 'meeting' ? 'Meeting' : 'Follow-up';
        $eventTitle = Str::of((string) ($row['follow_up_type'] ?? $label))
            ->replace('_', ' ')
            ->title()
            ->toString();
        $title = filled($related['label'] ?? null)
            ? $related['label'].' - '.$eventTitle
            : $eventTitle;

        return [
            'key' => $type.'-'.$row['id'],
            'id' => $row['id'],
            'type_key' => $type,
            'type_label' => $label,
            'title' => $title,
            'at' => $row['follow_up_at'],
            'all_day' => false,
            'status' => $row['status'],
            'priority' => $row['priority'] ?? null,
            'assigned_staff' => $row['assigned_staff'] ?? null,
            'related' => $related,
            'contact' => $row['contact'] ?? null,
            'view_url' => $this->relatedUrl($related),
            'follow_up' => $row,
            'completion' => $this->completion($row, $related),
        ];
    }

    private function completion(array $row, ?array $related): ?array
    {
        if (! filled($related['entity'] ?? null) || ! filled($related['id'] ?? null)) {
            return null;
        }

        return [
            'url' => '/crm/follow-ups/'.$row['id'],
            'method' => 'put',
            'permission' => 'crm-follow-ups-edit',
            'payload' => [
                'follow_up_type' => $row['follow_up_type'],
                'related_entity' => $related['entity'],
                'related_id' => $related['id'],
                'follow_up_at' => $row['follow_up_at'],
                'description' => $row['description'] ?? null,
                'result' => $row['result'] ?? null,
                'next_follow_up_at' => $row['next_follow_up_at'] ?? null,
                'remind_at' => $row['remind_at'] ?? null,
                'reminder_offset_minutes' => $row['reminder_offset_minutes'] ?? null,
                'reminder_channels' => $row['reminder_channels'] ?? [],
                'assigned_to' => $row['assigned_to'] ?? null,
                'status' => $row['status'],
            ],
        ];
    }

    private function relatedUrl(?array $related): ?string
    {
        return match ($related['entity'] ?? null) {
            'lead' => '/admin/crm/leads/'.$related['id'],
            'customer' => '/admin/customers/'.$related['id'].'/profile',
            default => null,
        };
    }
}
