<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('support_ticket_replies', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('inbox_message_id')->nullable()->unique();
            $table->foreignId('ticket_id')->constrained('support_tickets')->cascadeOnDelete();
            $table->text('message');
            $table->string('type')->default('reply');  // reply|note|status_change|assignment
            $table->boolean('is_internal')->default(false);
            $table->foreignId('author_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('author_name')->nullable();
            $table->string('author_email')->nullable();
            $table->string('author_type')->default('staff'); // staff|customer|system

            $table->timestamps();
            $table->softDeletes();

            $table->index(['ticket_id', 'is_internal'], 'str_ticket_internal_idx');
            $table->index(['ticket_id', 'id'], 'str_ticket_cursor_idx');

        });
    }

    public function down(): void
    {
        Schema::dropIfExists('support_ticket_replies');
    }
};
