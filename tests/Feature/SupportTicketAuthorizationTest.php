<?php

namespace Tests\Feature;

use App\Models\InboxMessage;
use App\Models\Module as AppModule;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketReply;
use Modules\SupportTickets\Providers\SupportTicketsServiceProvider;
use Modules\SupportTickets\Services\SupportTicketInboxBridge;
use Tests\TestCase;

class SupportTicketAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/SupportTickets/Database/Migrations',
            '--realpath' => false,
        ]);

        $this->app->register(SupportTicketsServiceProvider::class);

        Route::middleware(['api', 'auth:sanctum'])
            ->prefix('api/v1/admin')
            ->group(base_path('Modules/SupportTickets/Routes/admin_api.php'));
    }

    public function test_super_admin_creator_assignee_and_reply_permission_holder_can_reply(): void
    {
        $creator = User::factory()->create();
        $assignee = User::factory()->create();
        $permitted = $this->staffWithPermissions(['support-tickets-reply']);
        $superAdmin = $this->superAdmin();
        $ticket = $this->ticketCreatedBy($creator);
        $ticket->assignees()->attach($assignee->id, ['assigned_by' => $creator->id]);

        foreach ([$creator, $assignee, $permitted, $superAdmin] as $index => $staff) {
            Sanctum::actingAs($staff);

            $this->postJson("/api/v1/admin/support-tickets/{$ticket->id}/replies", [
                'message' => "Authorized reply {$index}",
            ])->assertCreated();
        }

        $this->assertDatabaseCount('support_ticket_replies', 4);
    }

    public function test_unrelated_staff_cannot_view_or_reply_to_ticket(): void
    {
        $creator = User::factory()->create();
        $unrelated = User::factory()->create();
        $ticket = $this->ticketCreatedBy($creator);

        Sanctum::actingAs($unrelated);

        $this->getJson("/api/v1/admin/support-tickets/{$ticket->id}")->assertForbidden();
        $this->getJson("/api/v1/admin/support-tickets/{$ticket->id}/replies")->assertForbidden();
        $this->postJson("/api/v1/admin/support-tickets/{$ticket->id}/replies", [
            'message' => 'This reply must be rejected.',
        ])->assertForbidden();

        $this->assertDatabaseCount('support_ticket_replies', 0);
    }

    public function test_only_reply_author_or_super_admin_can_edit_and_delete_staff_reply(): void
    {
        $creator = User::factory()->create();
        $author = User::factory()->create();
        $otherAssignee = User::factory()->create();
        $superAdmin = $this->superAdmin();
        $ticket = $this->ticketCreatedBy($creator);
        $ticket->assignees()->attach([
            $author->id => ['assigned_by' => $creator->id],
            $otherAssignee->id => ['assigned_by' => $creator->id],
        ]);
        $reply = SupportTicketReply::query()->create([
            'ticket_id' => $ticket->id,
            'message' => 'Original message',
            'type' => 'reply',
            'is_internal' => false,
            'author_id' => $author->id,
            'author_name' => $author->name,
            'author_type' => 'staff',
        ]);

        Sanctum::actingAs($otherAssignee);
        $this->putJson("/api/v1/admin/support-tickets/{$ticket->id}/replies/{$reply->id}", [
            'message' => 'Unauthorized edit',
        ])->assertForbidden();

        Sanctum::actingAs($author);
        $this->putJson("/api/v1/admin/support-tickets/{$ticket->id}/replies/{$reply->id}", [
            'message' => 'Author edit',
        ])->assertOk();

        Sanctum::actingAs($superAdmin);
        $this->deleteJson("/api/v1/admin/support-tickets/{$ticket->id}/replies/{$reply->id}")
            ->assertOk();

        $this->assertSoftDeleted('support_ticket_replies', ['id' => $reply->id]);
    }

    public function test_core_inbox_support_ticket_message_actions_are_authorized_and_synced(): void
    {
        $author = $this->staffWithPermissions(['support-tickets-list', 'support-tickets-reply']);
        $otherStaff = User::factory()->create(['user_type' => 'admin']);
        $otherStaff->roles()->attach($author->roles()->pluck('roles.id')->all());
        $ticket = $this->ticketCreatedBy($author);

        Sanctum::actingAs($author);
        $replyId = $this->postJson("/api/v1/admin/support-tickets/{$ticket->id}/replies", [
            'message' => 'Original Core Inbox reply',
        ])
            ->assertCreated()
            ->json('data.id');

        $ticket->refresh();
        $reply = SupportTicketReply::query()->findOrFail($replyId);
        $this->assertNotNull($ticket->inbox_item_id);
        $this->assertNotNull($reply->inbox_message_id);

        $authorMessage = collect(
            $this->getJson("/api/v1/admin/inbox/{$ticket->inbox_item_id}/messages")
                ->assertOk()
                ->json('data.items')
        )->firstWhere('id', $reply->inbox_message_id);

        $this->assertSame(['edit', 'delete'], $authorMessage['actions']);

        Sanctum::actingAs($otherStaff);
        $this->getJson("/api/v1/admin/inbox/{$ticket->inbox_item_id}/messages")
            ->assertNotFound();
        $this->putJson("/api/v1/admin/inbox/{$ticket->inbox_item_id}/messages/{$reply->inbox_message_id}", [
            'body' => 'Unauthorized Core Inbox edit',
        ])->assertNotFound();

        Sanctum::actingAs($author);
        $this->putJson("/api/v1/admin/inbox/{$ticket->inbox_item_id}/messages/{$reply->inbox_message_id}", [
            'body' => 'Edited from Core Inbox',
        ])
            ->assertOk()
            ->assertJsonPath('data.body', 'Edited from Core Inbox')
            ->assertJsonPath('data.actions.0', 'edit')
            ->assertJsonPath('data.actions.1', 'delete');

        $this->assertDatabaseHas('support_ticket_replies', [
            'id' => $reply->id,
            'message' => 'Edited from Core Inbox',
        ]);
        $this->assertDatabaseHas('inbox_messages', [
            'id' => $reply->inbox_message_id,
            'body' => 'Edited from Core Inbox',
        ]);

        $this->deleteJson("/api/v1/admin/inbox/{$ticket->inbox_item_id}/messages/{$reply->inbox_message_id}")
            ->assertOk();

        $this->assertSoftDeleted('support_ticket_replies', ['id' => $reply->id]);
        $this->assertSoftDeleted('inbox_messages', ['id' => $reply->inbox_message_id]);
    }

    public function test_core_inbox_can_replace_support_ticket_reply_attachments(): void
    {
        Storage::fake('local');
        $author = $this->staffWithPermissions(['support-tickets-list', 'support-tickets-reply']);
        $ticket = $this->ticketCreatedBy($author);

        Sanctum::actingAs($author);
        $this->post("/api/v1/admin/support-tickets/{$ticket->id}/replies", [
            'message' => 'Reply with original attachment',
            'attachments' => [UploadedFile::fake()->create('original.pdf', 20, 'application/pdf')],
        ])->assertCreated();

        $ticket->refresh();
        $reply = SupportTicketReply::query()->latest('id')->firstOrFail();
        $originalSupportAttachmentId = $reply->attachments()->value('id');
        $message = InboxMessage::query()
            ->with('attachments')
            ->findOrFail($reply->inbox_message_id);
        $originalInboxAttachmentId = $message->attachments->firstOrFail()->id;

        $this->post("/api/v1/admin/inbox/{$ticket->inbox_item_id}/messages/{$message->id}", [
            '_method' => 'PUT',
            'body' => 'Reply with replacement attachment',
            'attachments' => [UploadedFile::fake()->create('replacement.pdf', 25, 'application/pdf')],
            'remove_attachment_ids' => [$originalInboxAttachmentId],
        ])
            ->assertOk()
            ->assertJsonPath('data.body', 'Reply with replacement attachment')
            ->assertJsonCount(1, 'data.attachments')
            ->assertJsonPath('data.attachments.0.name', 'replacement.pdf');

        $this->assertDatabaseMissing('support_ticket_attachments', ['id' => $originalSupportAttachmentId]);
        $this->assertDatabaseMissing('inbox_message_attachments', ['id' => $originalInboxAttachmentId]);
        $this->assertDatabaseHas('support_ticket_attachments', [
            'reply_id' => $reply->id,
            'file_name' => 'replacement.pdf',
        ]);
        $this->assertDatabaseHas('inbox_message_attachments', [
            'inbox_message_id' => $message->id,
            'name' => 'replacement.pdf',
        ]);
    }

    public function test_ticket_list_permission_checks_do_not_add_queries_per_ticket(): void
    {
        $staff = $this->staffWithPermissions(['support-tickets-list']);
        SupportTicket::withoutEvents(function () use ($staff): void {
            foreach (range(1, 20) as $number) {
                SupportTicket::query()->create([
                    'ticket_number' => "TKT-PERF-{$number}",
                    'subject' => "Performance ticket {$number}",
                    'description' => 'Query-count fixture.',
                    'priority' => 'medium',
                    'status' => 'open',
                    'source' => 'manual',
                    'created_by' => $staff->id,
                ]);
            }
        });

        Sanctum::actingAs($staff);
        DB::flushQueryLog();
        DB::enableQueryLog();

        $this->getJson('/api/v1/admin/support-tickets?per_page=20')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 20);

        $queries = collect(DB::getQueryLog())->pluck('query');
        $assigneeQueries = $queries->filter(
            fn (string $query): bool => str_contains(strtolower($query), 'support_ticket_assignees')
        );

        $this->assertLessThan(15, $queries->count(), 'Ticket list query count should remain bounded.');
        $this->assertLessThanOrEqual(1, $assigneeQueries->count(), 'Assignees must be eager-loaded once, not queried per ticket.');
    }

    public function test_category_create_uses_active_status_and_internal_sort_default_then_allows_status_on_edit(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $categoryId = $this->postJson('/api/v1/admin/support-ticket-categories', [
            'name' => 'Visa Support',
            'description' => 'Visa-related support requests.',
            'color' => '#3b82f6',
            'icon' => 'Tag',
        ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.sort_order', 0)
            ->json('data.id');

        $this->assertDatabaseHas('support_ticket_categories', [
            'id' => $categoryId,
            'slug' => 'visa-support',
            'status' => 'active',
            'sort_order' => 0,
        ]);

        $this->putJson("/api/v1/admin/support-ticket-categories/{$categoryId}", [
            'name' => 'Visa Support',
            'description' => 'Updated description.',
            'color' => '#2563eb',
            'icon' => 'Tag',
            'status' => 'inactive',
        ])
            ->assertOk()
            ->assertJsonPath('data.status', 'inactive');
    }

    public function test_category_create_rejects_status_and_sort_order_overrides(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $this->postJson('/api/v1/admin/support-ticket-categories', [
            'name' => 'Unsafe Defaults',
            'color' => '#3b82f6',
            'status' => 'inactive',
            'sort_order' => 99,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status', 'sort_order']);
    }

    private function ticketCreatedBy(User $creator): SupportTicket
    {
        $ticket = SupportTicket::query()->create([
            'subject' => 'Authorization test ticket',
            'description' => 'Permission matrix test.',
            'priority' => 'medium',
            'status' => 'open',
            'source' => 'manual',
            'created_by' => $creator->id,
        ]);

        app(SupportTicketInboxBridge::class)->ensure($ticket);

        return $ticket->refresh();
    }

    private function staffWithPermissions(array $permissionKeys): User
    {
        $suffix = Str::lower(Str::random(10));
        $module = AppModule::query()->create([
            'slug' => "support-ticket-test-{$suffix}",
            'name' => 'Support Ticket Test',
            'module_for' => 'admin',
        ]);
        $role = Role::query()->create([
            'name' => 'Support Ticket Test Staff',
            'slug' => "support-ticket-test-staff-{$suffix}",
            'role_for' => 'admin',
            'is_active' => true,
        ]);

        foreach ($permissionKeys as $permissionKey) {
            $permission = Permission::query()->create([
                'module_id' => $module->id,
                'permission_key' => $permissionKey,
                'name' => str($permissionKey)->headline()->toString(),
                'action' => 'view',
                'status' => true,
            ]);
            $role->permissions()->attach($permission);
        }

        $staff = User::factory()->create(['user_type' => 'admin']);
        $staff->roles()->attach($role);

        return $staff;
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create(['user_type' => 'admin']);
        $role = Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $user->roles()->attach($role);

        return $user;
    }
}
