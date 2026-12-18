<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Notification;
use App\Models\NotificationUser;
use App\Models\Role;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Providers\SupportTicketsServiceProvider;
use Tests\TestCase;

/** Customer and staff talk about an order on its own page; behind it is a support ticket staff work as usual. */
class OrderConversationTest extends TestCase
{
    use RefreshDatabase;

    private User $customer;

    private User $admin;

    private EcommerceOrder $order;

    protected function setUp(): void
    {
        parent::setUp();

        $this->app->register(SupportTicketsServiceProvider::class);
        Artisan::call('migrate', ['--path' => 'Modules/Ecommerce/Database/Migrations', '--realpath' => false]);
        Artisan::call('migrate', ['--path' => 'Modules/SupportTickets/Database/Migrations', '--realpath' => false]);
        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/SupportTickets/Routes/api.php'));
        Route::middleware(['api', 'auth:sanctum'])->prefix('api/v1/admin')->group(base_path('Modules/SupportTickets/Routes/admin_api.php'));
        Route::getRoutes()->refreshNameLookups();
        Storage::fake(config('filesystems.default'));
        Storage::fake('local');
        $this->mock(NotificationService::class, function ($mock): void {
            $mock->shouldReceive('send')->andReturn(new Notification);
            $mock->shouldReceive('markReadFor')->andReturn(0);
        });

        $this->admin = User::factory()->create(['user_type' => 'admin', 'status' => 'active']);
        $this->admin->roles()->attach(Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]));
        $this->customer = User::factory()->create(['user_type' => 'customer', 'email' => 'nusrat@example.com', 'email_verified_at' => now()]);
        $customer = Customer::query()->create(['customer_code' => 'C-1001', 'name' => 'Nusrat Jahan', 'email' => 'nusrat@example.com', 'portal_user_id' => $this->customer->id, 'portal_enabled' => true]);
        $this->order = EcommerceOrder::query()->create([
            'order_number' => 'ORD-000777', 'customer_id' => $customer->id,
            'customer_name' => 'Nusrat Jahan', 'customer_email' => 'nusrat@example.com',
            'currency' => 'BDT', 'subtotal' => 10000, 'grand_total' => 10000,
            'order_status' => 'confirmed', 'payment_status' => 'unpaid', 'payment_method' => 'cash_on_delivery', 'placed_at' => now(),
        ]);
    }

    public function test_customer_and_staff_talk_about_the_order_in_one_thread(): void
    {
        Sanctum::actingAs($this->customer);
        $this->getJson("/api/v1/customer/order-messages/{$this->order->id}")->assertOk()->assertJsonPath('data.messages', []);

        $this->post("/api/v1/customer/order-messages/{$this->order->id}", [
            'message' => 'Can I add one more item?',
            'attachments' => [UploadedFile::fake()->create('receipt.pdf', 100, 'application/pdf')],
        ], ['Accept' => 'application/json'])->assertCreated();

        $ticket = SupportTicket::query()->firstOrFail();
        $this->assertSame('order', $ticket->related_type);
        $this->assertSame('ORD-000777', $ticket->order_ref);
        $this->assertSame('order', $ticket->module);
        $this->assertStringContainsString('ORD-000777', $ticket->subject);

        Sanctum::actingAs($this->admin);
        $this->getJson("/api/v1/admin/order-conversations/{$this->order->id}")
            ->assertOk()
            ->assertJsonPath('data.messages.0.body', 'Can I add one more item?')
            ->assertJsonPath('data.messages.0.attachments.0.name', 'receipt.pdf');
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Yes, we can add it before dispatch.'])->assertCreated();
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Check stock first.', 'is_internal' => true])->assertCreated();
        $this->getJson("/api/v1/admin/order-conversations/{$this->order->id}")->assertJsonCount(3, 'data.messages')->assertJsonPath('data.messages.2.internal', true);

        Sanctum::actingAs($this->customer);
        $thread = $this->getJson("/api/v1/customer/order-messages/{$this->order->id}")
            ->assertJsonCount(2, 'data.messages')
            ->assertJsonPath('data.messages.1.from', 'staff')
            ->assertJsonPath('data.messages.1.author', 'Our team')
            ->assertJsonMissing(['body' => 'Check stock first.']);
        $this->get("/api/v1/customer/order-messages/{$this->order->id}/attachments/{$thread->json('data.messages.0.attachments.0.id')}")->assertOk();

        // A reply goes on the same ticket; once it is closed, the next message opens a new one in the same thread.
        $this->postJson("/api/v1/customer/order-messages/{$this->order->id}", ['message' => 'Thank you, please add it.'])->assertCreated();
        $this->assertSame(1, SupportTicket::query()->count());
        $ticket->update(['status' => 'closed']);
        $this->postJson("/api/v1/customer/order-messages/{$this->order->id}", ['message' => 'One more question about delivery.'])->assertCreated();
        $this->assertSame(2, SupportTicket::query()->count());
        $this->getJson("/api/v1/customer/order-messages/{$this->order->id}")->assertJsonCount(4, 'data.messages')->assertJsonPath('data.messages.3.body', 'One more question about delivery.');
    }

    public function test_staff_can_start_the_conversation_and_others_cannot_see_it(): void
    {
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Your order ships tomorrow morning.'])->assertCreated();

        Sanctum::actingAs($this->customer);
        $this->getJson("/api/v1/customer/order-messages/{$this->order->id}")
            ->assertJsonCount(1, 'data.messages')
            ->assertJsonPath('data.messages.0.body', 'Your order ships tomorrow morning.');
        $this->postJson("/api/v1/customer/order-messages/{$this->order->id}", ['message' => 'Great, thanks!'])->assertCreated();
        $this->assertSame(1, SupportTicket::query()->count());

        $stranger = User::factory()->create(['user_type' => 'customer', 'email' => 'other@example.com', 'email_verified_at' => now()]);
        Customer::query()->create(['customer_code' => 'C-1002', 'name' => 'Other', 'email' => 'other@example.com', 'portal_user_id' => $stranger->id, 'portal_enabled' => true]);
        Sanctum::actingAs($stranger);
        $this->getJson("/api/v1/customer/order-messages/{$this->order->id}")->assertNotFound();
        $this->postJson("/api/v1/customer/order-messages/{$this->order->id}", ['message' => 'Hello?'])->assertNotFound();
    }

    public function test_a_staff_reply_lands_in_the_customers_bell_and_opening_the_thread_reads_it(): void
    {
        // The real notifications this time, not the mock from setUp.
        $this->app->forgetInstance(NotificationService::class);
        Event::fake();
        Queue::fake();

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Your order ships tomorrow.'])->assertCreated();
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Ask the warehouse.', 'is_internal' => true])->assertCreated();

        // One notice for the public reply, none for the internal note.
        $notices = NotificationUser::query()->with('notification')->where('user_id', $this->customer->id)->where('panel', 'customer')->get();
        $this->assertCount(1, $notices);
        $this->assertNull($notices->first()->read_at);
        $this->assertSame('New message about order ORD-000777', $notices->first()->notification->title);
        $this->assertSame("/account/orders/{$this->order->id}", $notices->first()->notification->data['route'] ?? null);

        Sanctum::actingAs($this->customer);
        $this->getJson('/api/v1/customer/notifications/unread-count')->assertJsonPath('data.count', 1);
        $this->getJson("/api/v1/customer/order-messages/{$this->order->id}")->assertOk();
        $this->getJson('/api/v1/customer/notifications/unread-count')->assertJsonPath('data.count', 0);
        $this->assertNotNull($notices->first()->fresh()->read_at);
    }

    public function test_staff_see_which_orders_wait_for_a_reply(): void
    {
        $waiting = fn () => $this->getJson('/api/v1/admin/order-conversations/waiting?'.http_build_query(['ids' => [$this->order->id]]))->assertOk()->json('data.ids');
        $flag = fn () => $this->getJson("/api/v1/admin/order-conversations/{$this->order->id}")->json('data.waiting_for_reply');

        // Staff start it: nothing to answer yet.
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Your order ships tomorrow.'])->assertCreated();
        $this->assertSame([], $waiting());
        $this->assertFalse($flag());

        Sanctum::actingAs($this->customer);
        $this->postJson("/api/v1/customer/order-messages/{$this->order->id}", ['message' => 'Can it ship today?'])->assertCreated();

        Sanctum::actingAs($this->admin);
        $this->assertSame([$this->order->id], $waiting());
        $this->assertTrue($flag());

        // An internal note is not an answer; a reply is.
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Ask the warehouse.', 'is_internal' => true])->assertCreated();
        $this->assertSame([$this->order->id], $waiting());
        $this->postJson("/api/v1/admin/order-conversations/{$this->order->id}", ['message' => 'Yes, it ships today.'])->assertCreated();
        $this->assertSame([], $waiting());

        // A closed conversation waits for nobody.
        Sanctum::actingAs($this->customer);
        $this->postJson("/api/v1/customer/order-messages/{$this->order->id}", ['message' => 'Thanks!'])->assertCreated();
        SupportTicket::query()->update(['status' => 'closed']);
        Sanctum::actingAs($this->admin);
        $this->assertSame([], $waiting());
    }
}
