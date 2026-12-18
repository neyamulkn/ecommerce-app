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
        Schema::create('contact_form_submissions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('inbox_item_id')->nullable()->unique();
            $table->string('form_name')->nullable();
            $table->json('fields'); // Store field data as JSON
            $table->string('lead_handling', 20)->default('default')->index();
            $table->string('locale', 10)->nullable()->index();
            $table->text('source_url')->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->string('status')->default('unread'); // unread, read
            $table->text('notes')->nullable();
            $table->string('submitted_from_ip')->nullable();
            $table->json('visitor_location')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('contact_form_submissions');
    }
};
