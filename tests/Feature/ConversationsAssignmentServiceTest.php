<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Event;
use Mockery\MockInterface;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ConversationAssignmentHistory;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationTeam;
use Modules\Conversations\Services\AssignmentService;
use Tests\TestCase;

class ConversationsAssignmentServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/Conversations/Database/Migrations',
            '--realpath' => false,
        ]);

        Event::fake();
    }

    public function test_least_busy_skips_staff_who_are_on_leave(): void
    {
        $busy = User::factory()->create(['name' => 'Busy Agent']);
        $available = User::factory()->create(['name' => 'Available Agent']);
        $onLeave = User::factory()->create(['name' => 'Agent On Leave']);
        $team = ConversationTeam::create(['name' => 'Visa Team', 'is_active' => true]);
        $team->members()->sync([
            $busy->id => ['assignment_status' => 'available'],
            $available->id => ['assignment_status' => 'available'],
            $onLeave->id => ['assignment_status' => 'on_leave'],
        ]);

        $this->conversation(['assigned_to' => $busy->id, 'assigned_team_id' => $team->id]);
        $target = $this->conversation();
        $this->mockNotificationFor($available->id);

        $assigned = app(AssignmentService::class)
            ->assignAutomatically($target, $team->id, 'least_busy');

        $this->assertSame($available->id, $assigned->assigned_to);
        $this->assertSame($team->id, $assigned->assigned_team_id);
        $this->assertDatabaseHas('conversation_assignment_histories', [
            'conversation_id' => $target->id,
            'assigned_staff_id' => $available->id,
            'strategy' => 'least_busy',
        ]);
    }

    public function test_round_robin_selects_the_staff_waiting_longest(): void
    {
        $first = User::factory()->create(['name' => 'First Agent']);
        $second = User::factory()->create(['name' => 'Second Agent']);
        $team = ConversationTeam::create(['name' => 'Sales Team', 'is_active' => true]);
        $team->members()->sync([
            $first->id => ['assignment_status' => 'available'],
            $second->id => ['assignment_status' => 'available'],
        ]);

        ConversationAssignmentHistory::create([
            'conversation_id' => $this->conversation()->id,
            'assigned_team_id' => $team->id,
            'assigned_staff_id' => $first->id,
            'source' => 'system',
            'strategy' => 'round_robin',
        ]);

        $target = $this->conversation();
        $this->mockNotificationFor($second->id);

        $assigned = app(AssignmentService::class)
            ->assignAutomatically($target, $team->id, 'round_robin');

        $this->assertSame($second->id, $assigned->assigned_to);
    }

    private function mockNotificationFor(int $userId): void
    {
        $this->mock(NotificationService::class, function (MockInterface $mock) use ($userId): void {
            $mock->shouldReceive('sendToUser')
                ->once()
                ->withArgs(fn (int $recipientId): bool => $recipientId === $userId)
                ->andReturn(new Notification());
        });
    }

    private function conversation(array $attributes = []): Conversation
    {
        $account = ChannelAccount::create([
            'label' => 'Test Account',
            'external_id' => fake()->unique()->numerify('###############'),
            'access_token' => 'test-token',
            'status' => 'active',
        ]);
        $contact = ChannelContact::create([
            'account_id' => $account->id,
            'external_id' => fake()->unique()->numerify('############'),
            'phone' => fake()->unique()->numerify('############'),
            'name' => 'Test Contact',
        ]);

        return Conversation::create(array_merge([
            'account_id' => $account->id,
            'contact_id' => $contact->id,
            'status' => 'open',
        ], $attributes));
    }
}
