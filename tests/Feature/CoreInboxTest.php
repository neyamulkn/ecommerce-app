<?php

namespace Tests\Feature;

use App\Models\InboxContact;
use App\Models\InboxItem;
use App\Models\InboxMessage;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CoreInboxTest extends TestCase
{
    use RefreshDatabase;

    public function test_read_cursor_keeps_unread_counts_and_seen_by_staff_specific(): void
    {
        [$firstStaff, $secondStaff] = $this->superAdmins(2);
        $item = $this->inboxItem();
        $this->inboundMessage($item, 'First message');
        $this->inboundMessage($item, 'Second message');

        Sanctum::actingAs($firstStaff);
        $this->postJson("/api/v1/admin/inbox/{$item->id}/read")->assertOk();
        $third = $this->inboundMessage($item, 'Third message');

        $this->getJson('/api/v1/admin/inbox')
            ->assertOk()
            ->assertJsonPath('data.items.0.unread_count', 1);

        $messages = $this->getJson("/api/v1/admin/inbox/{$item->id}/messages")
            ->assertOk()
            ->json('data.items');

        $this->assertSame($firstStaff->name, $messages[0]['staff_seen_by'][0]['name']);
        $this->assertSame([], collect($messages)->firstWhere('id', $third->id)['staff_seen_by']);

        Sanctum::actingAs($secondStaff);
        $this->getJson('/api/v1/admin/inbox')
            ->assertOk()
            ->assertJsonPath('data.items.0.unread_count', 3);
    }

    public function test_inbox_appearance_is_validated_saved_and_returned(): void
    {
        [$admin] = $this->superAdmins(1);
        Sanctum::actingAs($admin);

        $settings = $this->getJson('/api/v1/admin/inbox/appearance')
            ->assertOk()
            ->json('data');
        $settings['colors']['outgoing_background'] = '#123456';
        $settings['density'] = 'compact';

        $this->putJson('/api/v1/admin/inbox/appearance', $settings)
            ->assertOk()
            ->assertJsonPath('data.colors.outgoing_background', '#123456')
            ->assertJsonPath('data.density', 'compact');

        $settings['colors']['accent'] = 'javascript:alert(1)';
        $this->putJson('/api/v1/admin/inbox/appearance', $settings)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('colors.accent');
    }

    private function inboxItem(): InboxItem
    {
        $contact = InboxContact::query()->create([
            'workspace_key' => 'default',
            'name' => 'Inbox Customer',
            'email' => 'inbox@example.test',
        ]);
        $item = InboxItem::query()->create([
            'workspace_key' => 'default',
            'contact_id' => $contact->id,
            'item_type' => 'enquiry',
            'subject' => 'Core Inbox test',
            'status' => 'open',
            'priority' => 'normal',
            'opened_at' => now(),
            'last_activity_at' => now(),
        ]);
        $item->sources()->create([
            'workspace_key' => 'default',
            'provider_key' => 'enquiries',
            'source_type' => 'contact_form_submission',
            'source_id' => 'test-'.$item->id,
            'channel' => 'email',
            'is_primary' => true,
            'can_reply' => true,
        ]);

        return $item;
    }

    private function inboundMessage(InboxItem $item, string $body): InboxMessage
    {
        $message = $item->messages()->create([
            'workspace_key' => 'default',
            'inbox_item_source_id' => $item->sources()->value('id'),
            'direction' => 'inbound',
            'visibility' => 'public',
            'sender_type' => 'customer',
            'sender_name' => 'Inbox Customer',
            'message_type' => 'text',
            'body' => $body,
            'status' => 'received',
        ]);
        $item->update([
            'last_message_id' => $message->id,
            'last_message_preview' => $body,
            'unread_count' => $item->unread_count + 1,
            'last_activity_at' => now(),
        ]);

        return $message;
    }

    /** @return array<int, User> */
    private function superAdmins(int $count): array
    {
        $role = Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);

        return User::factory()->count($count)->create(['user_type' => 'admin'])
            ->each(fn (User $user) => $user->roles()->attach($role))
            ->all();
    }
}
