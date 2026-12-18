<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('short_links', function (Blueprint $table): void {
            $table->id();
            $table->string('token', 16)->unique();
            $table->string('title')->nullable();
            $table->text('destination_url');
            $table->char('destination_hash', 64);
            $table->string('purpose', 20)->default('manual')->index();
            $table->nullableMorphs('linkable');
            $table->string('channel', 20)->nullable();
            $table->unsignedBigInteger('click_count')->default(0);
            $table->timestamp('first_clicked_at')->nullable();
            $table->timestamp('last_clicked_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->boolean('is_active')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(
                ['purpose', 'linkable_type', 'linkable_id', 'channel', 'destination_hash'],
                'short_links_context_unique',
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('short_links');
    }
};
