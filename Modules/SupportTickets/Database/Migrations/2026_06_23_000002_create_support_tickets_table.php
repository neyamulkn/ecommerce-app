<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('support_tickets', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('inbox_item_id')->nullable()->unique();

            // Ticket identity
            $table->string('ticket_number')->unique()->index();
            $table->string('subject');
            $table->text('description');

            // Classification
            $table->foreignId('category_id')->nullable()->constrained('support_ticket_categories')->nullOnDelete();
            $table->string('priority')->default('medium')->index(); // low|medium|high|urgent
            $table->string('status')->default('open')->index();     // open|in_progress|pending|resolved|closed
            $table->string('module')->nullable()->index();          // order|product|general
            $table->string('related_type', 100)->nullable()->index();
            $table->string('order_ref')->nullable()->index();

            // Channel
            $table->string('source')->default('manual')->index();  // portal|email|whatsapp|phone|manual

            // Parties
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('customer_name')->nullable();
            $table->string('customer_email')->nullable()->index();
            $table->string('customer_phone')->nullable();
            $table->text('customer_address')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();

            // SLA
            $table->timestamp('first_response_at')->nullable();
            $table->timestamp('first_response_due_at')->nullable()->index();
            $table->timestamp('first_response_breached_at')->nullable()->index();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('due_at')->nullable()->index();
            $table->timestamp('resolution_breached_at')->nullable()->index();

            // Notes
            $table->text('internal_note')->nullable();

            // Audit
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'priority', 'created_at'], 'st_status_priority_idx');
            $table->index('created_at', 'support_tickets_created_at_idx');
            $table->index(['assigned_to', 'status'], 'st_assigned_status_idx');
            $table->index(['assigned_to', 'deleted_at', 'created_at'], 'support_tickets_staff_period_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('support_tickets');
    }
};
