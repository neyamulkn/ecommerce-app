<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Bus;
use Mockery\MockInterface;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationAutomation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Models\ConversationTeam;
use Modules\Conversations\Services\AutomationService;
use Modules\Conversations\Services\ContactService;
use Modules\Conversations\Services\ConversationService;
use Modules\Conversations\Services\CrmLinkService;
use Modules\Conversations\Services\MessageService;
use Modules\Conversations\Services\OperationalNotificationService;
use Tests\TestCase;

class ConversationsAutomationServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/Conversations/Database/Migrations',
            '--realpath' => false,
        ]);

        Bus::fake();
        InstalledPackage::query()->updateOrCreate(
            ['slug' => 'conversations'],
            [
                'name' => 'Conversations',
                'status' => InstalledPackage::STATUS_ENABLED,
            ],
        );
    }

    public function test_once_per_conversation_prevents_repeated_auto_reply(): void
    {
        $conversation = $this->conversation();
        $automation = ConversationAutomation::create([
            'name' => 'Welcome once',
            'trigger' => 'incoming_message',
            'conditions' => ['once_per_conversation' => true],
            'actions' => ['auto_reply' => 'Welcome', 'stop_after_match' => true],
            'priority' => 10,
            'is_active' => true,
        ]);
        $firstInbound = $this->inbound($conversation, 'Hello');

        app(AutomationService::class)->runForInbound($conversation->refresh(), $firstInbound, true);
        $secondInbound = $this->inbound($conversation, 'Hello again');
        app(AutomationService::class)->runForInbound($conversation->refresh(), $secondInbound, false);

        $this->assertSame(1, $conversation->messages()->where('direction', 'outbound')->count());
        $this->assertSame(1, $automation->logs()->where('status', 'success')->count());
    }

    public function test_cooldown_blocks_repeat_until_the_window_expires(): void
    {
        $conversation = $this->conversation();
        $automation = ConversationAutomation::create([
            'name' => 'Hourly keyword reply',
            'trigger' => 'keyword_match',
            'conditions' => ['keyword' => 'visa', 'cooldown_minutes' => 60],
            'actions' => ['auto_reply' => 'Visa requirements', 'stop_after_match' => true],
            'priority' => 10,
            'is_active' => true,
        ]);

        app(AutomationService::class)->runForInbound($conversation, $this->inbound($conversation, 'visa'), false);
        app(AutomationService::class)->runForInbound($conversation->refresh(), $this->inbound($conversation, 'visa please'), false);
        $this->assertSame(1, $conversation->messages()->where('direction', 'outbound')->count());

        $automation->logs()->update(['executed_at' => now()->subMinutes(61)]);
        app(AutomationService::class)->runForInbound($conversation->refresh(), $this->inbound($conversation, 'visa update'), false);

        $this->assertSame(2, $conversation->messages()->where('direction', 'outbound')->count());
    }

    public function test_scheduled_inactivity_rule_closes_old_conversation(): void
    {
        $conversation = $this->conversation();
        $message = $this->inbound($conversation, 'Old message');
        $message->timestamps = false;
        $message->forceFill(['created_at' => now()->subDays(8), 'updated_at' => now()->subDays(8)])->saveQuietly();
        $conversation->update(['last_message_at' => now()->subDays(8)]);

        ConversationAutomation::create([
            'name' => 'Close inactive',
            'trigger' => 'conversation_inactive',
            'conditions' => ['days' => 7, 'once_per_conversation' => true],
            'actions' => ['conversation_status' => 'closed'],
            'priority' => 10,
            'is_active' => true,
        ]);

        $count = app(AutomationService::class)->runScheduled();

        $this->assertSame(1, $count);
        $this->assertSame('closed', $conversation->refresh()->status);
    }

    public function test_overdue_reminder_runs_once_for_each_customer_message(): void
    {
        $staff = User::factory()->create();
        $team = ConversationTeam::create(['name' => 'Support Team', 'is_active' => true]);
        $team->members()->sync([$staff->id => ['assignment_status' => 'available']]);
        $conversation = $this->conversation();
        $conversation->update(['assigned_to' => $staff->id, 'assigned_team_id' => $team->id]);
        $message = $this->inbound($conversation, 'I need help');
        $message->timestamps = false;
        $message->forceFill(['created_at' => now()->subMinutes(11), 'updated_at' => now()->subMinutes(11)])->saveQuietly();

        ConversationAutomation::create([
            'name' => 'Ten minute reminder',
            'trigger' => 'staff_response_overdue',
            'conditions' => ['minutes' => 10],
            'actions' => ['notify_staff' => true],
            'priority' => 10,
            'is_active' => true,
        ]);
        $this->mock(OperationalNotificationService::class, function (MockInterface $mock): void {
            $mock->shouldReceive('responseOverdue')->once();
        });

        $service = app(AutomationService::class);
        $this->assertSame(1, $service->runScheduled());
        $this->assertSame(0, $service->runScheduled());
    }

    public function test_staff_reply_changes_status_to_pending_customer(): void
    {
        $conversation = $this->conversation();
        $staff = User::factory()->create();

        app(MessageService::class)->sendText($conversation, 'How can I help?', $staff->id);

        $this->assertSame('pending', $conversation->refresh()->status);
    }

    public function test_new_message_flow_reopens_the_existing_closed_conversation(): void
    {
        $conversation = $this->conversation();
        $conversation->update(['status' => 'closed']);

        $reopened = app(ConversationService::class)->findOrOpenForContact(
            $conversation->contact,
            $conversation->account,
            true,
            true,
        );

        $this->assertSame($conversation->id, $reopened->id);
        $this->assertSame('open', $reopened->status);
    }

    public function test_new_number_is_normalized_and_auto_linked_to_existing_customer_records(): void
    {
        $portalUser = User::factory()->create(['user_type' => 'customer', 'phone' => '01712-345678']);
        $customer = Customer::create([
            'customer_code' => 'CUS-WA-001',
            'name' => 'Existing Customer',
            'phone' => '+880 1712 345678',
            'status' => 'active',
        ]);
        $account = ChannelAccount::create([
            'label' => 'Link Test',
            'channel' => 'whatsapp',
            'external_id' => fake()->unique()->numerify('###############'),
            'access_token' => 'test-token',
            'status' => 'active',
        ]);

        $contact = app(ContactService::class)
            ->findOrCreateByExternalId($account, '8801712345678', 'WhatsApp Name', '8801712345678');
        $contact = app(CrmLinkService::class)->syncExistingLinks($contact);

        $this->assertSame('+8801712345678', $contact->phone);
        $this->assertSame('WhatsApp Name', $contact->display_name);
        $this->assertSame($portalUser->id, $contact->linked_user_id);
        $this->assertSame($customer->id, $contact->crm_customer_id);
    }

    private function conversation(): Conversation
    {
        $account = ChannelAccount::create([
            'label' => 'Test Account',
            'channel' => 'whatsapp',
            'external_id' => fake()->unique()->numerify('###############'),
            'access_token' => 'test-token',
            'status' => 'active',
        ]);
        $contact = ChannelContact::create([
            'account_id' => $account->id,
            'channel' => 'whatsapp',
            'external_id' => fake()->unique()->numerify('############'),
            'phone' => fake()->unique()->numerify('############'),
            'name' => 'Test Contact',
        ]);

        return Conversation::create([
            'account_id' => $account->id,
            'channel' => 'whatsapp',
            'contact_id' => $contact->id,
            'status' => 'open',
            'is_within_24h_window' => true,
            'window_expires_at' => now()->addHours(24),
            'last_message_at' => now(),
        ]);
    }

    private function inbound(Conversation $conversation, string $body): ConversationMessage
    {
        return ConversationMessage::create([
            'conversation_id' => $conversation->id,
            'account_id' => $conversation->account_id,
            'channel' => 'whatsapp',
            'direction' => 'inbound',
            'type' => 'text',
            'body' => $body,
            'status' => 'delivered',
        ]);
    }
}
