<?php

namespace Tests\Unit\CRM;

use App\Contracts\CalendarEventProvider;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Container\Container;
use Modules\CRM\Services\CrmCalendarService;
use Modules\CRM\Services\CrmDashboardService;
use Tests\TestCase;

class CrmCalendarServiceTest extends TestCase
{
    public function test_it_merges_tagged_module_events_without_changing_crm_core(): void
    {
        cache()->forever('setting_site_settings', ['default' => ['business_timezone' => 'UTC']]);

        $container = new Container;
        $container->instance('test.order-calendar-provider', new class implements CalendarEventProvider
        {
            public function provide(User $viewer, CarbonInterface $start, CarbonInterface $end): array
            {
                return [
                    'types' => [
                        ['key' => 'order', 'label' => 'Orders', 'tone' => 'violet'],
                    ],
                    'events' => [
                        [
                            'key' => 'order-10',
                            'id' => 10,
                            'type_key' => 'order',
                            'type_label' => 'Order',
                            'title' => 'Order #10 delivery',
                            'at' => '2026-09-12',
                        ],
                    ],
                ];
            }
        });
        $container->tag(['test.order-calendar-provider'], CalendarEventProvider::TAG);

        $dashboard = $this->createMock(CrmDashboardService::class);
        $dashboard->expects($this->once())
            ->method('calendar')
            ->willReturn(['follow_ups' => [], 'meetings' => []]);

        $calendar = new CrmCalendarService($container, $dashboard);
        $result = $calendar->month(new User, '2026-09');

        $this->assertSame(['follow-up', 'meeting', 'order'], collect($result['event_types'])->pluck('key')->all());
        $this->assertSame('order-10', $result['events'][0]['key']);
        $this->assertSame('2026-08-30', $result['period']['from']);
        $this->assertSame('2026-10-10', $result['period']['to']);
    }
}
