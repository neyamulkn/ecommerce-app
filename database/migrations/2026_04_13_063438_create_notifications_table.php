<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table) {
            $table->id();

            $table->string('type', 50); // order_created, ticket_reply, etc
            $table->string('title')->nullable();
            $table->text('message')->nullable();

            $table->nullableMorphs('notifiable');
            // notifiable_id, notifiable_type

            $table->json('data')->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->string('channel', 20)->default('database');
            $table->tinyInteger('priority')->default(1);

            $table->string('idempotency_key', 190)->nullable()->unique();
            $table->timestamps();

            $table->index('type');
            $table->index('created_by');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
    }
};
