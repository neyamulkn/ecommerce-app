<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Services\ContactService;
use Modules\Conversations\Services\CrmLinkService;
use Modules\CRM\Models\CrmLead;
use Tests\TestCase;

class ConversationsCrmAutomationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', ['--path' => 'Modules/CRM/Database/Migrations', '--realpath' => false]);
        Artisan::call('migrate', ['--path' => 'Modules/Conversations/Database/Migrations', '--realpath' => false]);

        InstalledPackage::create([
            'slug' => 'crm',
            'name' => 'CRM',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);
        InstalledPackage::create([
            'slug' => 'conversations',
            'name' => 'WhatsApp',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => [
                'crm' => [
                    'enabled' => true,
                    'auto_create_lead' => true,
                    'duplicate_check' => true,
                    'default_lead_source' => 'whatsapp',
                    'default_lead_status' => 'new',
                    'default_pipeline_id' => 12,
                    'default_stage_id' => 34,
                    'assign_to_conversation_staff' => true,
                    'save_first_message_as_note' => true,
                ],
            ],
        ]);
    }

    public function test_whatsapp_lead_uses_defaults_and_message_is_added_to_timeline_notes(): void
    {
        $staff = User::factory()->create();
        $account = ChannelAccount::create([
            'label' => 'CRM Test',
            'channel' => 'whatsapp',
            'external_id' => '100000000000001',
            'access_token' => 'test-token',
            'status' => 'active',
        ]);
        $contact = app(ContactService::class)
            ->findOrCreateByExternalId($account, '8801712345678', 'Lead Contact', '8801712345678');
        $conversation = Conversation::create([
            'account_id' => $account->id,
            'channel' => 'whatsapp',
            'contact_id' => $contact->id,
            'status' => 'open',
            'assigned_to' => $staff->id,
        ]);
        $message = ConversationMessage::create([
            'conversation_id' => $conversation->id,
            'account_id' => $account->id,
            'channel' => 'whatsapp',
            'direction' => 'inbound',
            'type' => 'text',
            'body' => 'I need a visa package',
            'status' => 'delivered',
        ]);

        $result = app(CrmLinkService::class)->convertToLead($contact, $staff->id, true);
        $contact->refresh();
        app(CrmLinkService::class)->syncMessageActivity($contact, $message, true);

        $lead = CrmLead::findOrFail($result['id']);
        $this->assertTrue($result['was_created']);
        $this->assertSame('whatsapp', $lead->source);
        $this->assertSame('new', $lead->status);
        $this->assertSame($staff->id, $lead->assigned_to);
        $this->assertSame(12, $lead->metadata['default_pipeline_id']);
        $this->assertSame(34, $lead->metadata['default_stage_id']);
        $this->assertDatabaseHas('crm_notes', [
            'related_id' => $lead->id,
            'note' => 'Customer message: I need a visa package',
        ]);

        $duplicateContact = app(ContactService::class)
            ->findOrCreateByExternalId($account, '8801712345678-alt', 'Duplicate', '8801712345678');
        $duplicateContact->update(['phone' => '+8801712345678']);
        $duplicate = app(CrmLinkService::class)->convertToLead($duplicateContact, $staff->id, true);

        $this->assertFalse($duplicate['was_created']);
        $this->assertSame($lead->id, $duplicate['id']);
        $this->assertSame(1, CrmLead::count());
    }

    public function test_only_a_staff_reply_marks_a_whatsapp_lead_as_contacted(): void
    {
        $staff = User::factory()->create();
        [$contact, $conversation] = $this->conversation('8801712345670');
        $links = app(CrmLinkService::class);

        $lead = CrmLead::findOrFail($links->convertToLead($contact, $staff->id, true)['id']);
        $contact->refresh();
        $this->assertNull($lead->last_contacted_at);

        $links->syncMessageActivity($contact, $this->message($conversation, 'inbound', null, 'Is this available?'));
        $this->assertNull($lead->refresh()->last_contacted_at);

        $links->syncMessageActivity($contact, $this->message($conversation, 'outbound', null, 'Automatic welcome'));
        $this->assertNull($lead->refresh()->last_contacted_at);

        $links->syncMessageActivity($contact, $this->message($conversation, 'outbound', $staff->id, 'Yes, it is available'));
        $this->assertNotNull($lead->refresh()->last_contacted_at);
    }

    public function test_lead_made_after_a_staff_reply_starts_as_contacted(): void
    {
        $staff = User::factory()->create();
        [$contact, $conversation] = $this->conversation('8801712345671');
        $this->message($conversation, 'outbound', $staff->id, 'Hello from our team');

        $lead = CrmLead::findOrFail(app(CrmLinkService::class)->convertToLead($contact, $staff->id, true)['id']);

        $this->assertNotNull($lead->last_contacted_at);
    }

    private function conversation(string $phone): array
    {
        $account = ChannelAccount::create([
            'label' => 'CRM Test '.$phone,
            'channel' => 'whatsapp',
            'external_id' => $phone,
            'access_token' => 'test-token',
            'status' => 'active',
        ]);
        $contact = app(ContactService::class)->findOrCreateByExternalId($account, $phone, 'Lead Contact', $phone);

        return [$contact, Conversation::create([
            'account_id' => $account->id,
            'channel' => 'whatsapp',
            'contact_id' => $contact->id,
            'status' => 'open',
        ])];
    }

    private function message(Conversation $conversation, string $direction, ?int $sentBy, string $body): ConversationMessage
    {
        return ConversationMessage::create([
            'conversation_id' => $conversation->id,
            'account_id' => $conversation->account_id,
            'channel' => 'whatsapp',
            'direction' => $direction,
            'type' => 'text',
            'body' => $body,
            'status' => 'delivered',
            'sent_by' => $sentBy,
        ]);
    }
}
