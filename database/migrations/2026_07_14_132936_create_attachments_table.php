<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attachments', function (Blueprint $table) {
            $table->id();
            $table->morphs('attachable');
            $table->foreignId('media_id')->constrained('media')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('module_key', 50)->nullable()->index();
            $table->string('title')->nullable();
            $table->string('status', 50)->default('available')->index();
            $table->date('expiry_date')->nullable()->index();
            $table->timestamps();

            $table->unique(
                ['attachable_type', 'attachable_id', 'media_id'],
                'attachments_source_media_unique',
            );
            $table->index(['customer_id', 'created_at'], 'attachments_customer_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attachments');
    }
};
