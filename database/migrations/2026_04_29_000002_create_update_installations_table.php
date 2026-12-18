<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('update_installations', function (Blueprint $table) {
            $table->id();
            $table->string('purchase_code');
            $table->string('domain');
            $table->string('normalized_domain')->index();
            $table->string('customer_name')->nullable();
            $table->string('customer_email')->nullable();
            $table->string('current_version')->nullable();
            $table->boolean('domain_active')->default(false);
            $table->string('activation_status')->default('pending')->index('update_installations_activation_status_index');
            $table->timestamp('last_check_at')->nullable()->index('update_installations_last_check_at_index');
            $table->string('last_check_ip', 45)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['purchase_code', 'normalized_domain'], 'update_installations_purchase_domain_unique');
            $table->index(['activation_status', 'last_check_at'], 'update_installations_status_last_check_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('update_installations');
    }
};
