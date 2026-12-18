<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('google_sheet_connections', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('name');
            $table->string('sheet_url', 500)->nullable();
            $table->text('secret');
            $table->boolean('is_active')->default(true)->index();
            $table->json('field_mappings')->nullable();
            $table->json('detected_columns')->nullable();
            $table->string('lead_source')->nullable();
            $table->string('lead_status')->nullable();
            $table->string('lead_priority', 30)->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('store_unmapped_columns')->default(true);
            $table->boolean('skip_duplicate_phone')->default(true);
            $table->unsignedInteger('received_count')->default(0);
            $table->timestamp('last_received_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('google_sheet_submissions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('google_sheet_connection_id')->constrained('google_sheet_connections')->cascadeOnDelete();
            $table->string('row_key', 191);
            $table->json('payload');
            $table->string('status', 20)->default('pending')->index();
            // CRM is optional, so the lead reference is kept without a foreign key.
            $table->unsignedBigInteger('lead_id')->nullable()->index();
            $table->text('error')->nullable();
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();

            $table->unique(['google_sheet_connection_id', 'row_key'], 'gs_submissions_connection_row_unique');
            $table->index(['google_sheet_connection_id', 'status', 'id'], 'gs_submissions_connection_status_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('google_sheet_submissions');
        Schema::dropIfExists('google_sheet_connections');
    }
};
