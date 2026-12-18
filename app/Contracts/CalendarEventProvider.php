<?php

namespace App\Contracts;

use App\Models\User;
use Carbon\CarbonInterface;

interface CalendarEventProvider
{
    /**
     * Modules register providers from their service provider with:
     * $this->app->tag([OrderCalendarEventProvider::class], CalendarEventProvider::TAG);
     */
    public const TAG = 'calendar.event-providers';

    /**
     * Return an event bundle containing `types` and `events` arrays.
     *
     * Event type: key, label, tone.
     * Event: key, id, type_key, type_label, title, at, status and optional
     * priority, assigned_staff, related, contact, view_url and completion.
     * Completion: url, method, permission, payload.
     */
    public function provide(User $viewer, CarbonInterface $start, CarbonInterface $end): array;
}
