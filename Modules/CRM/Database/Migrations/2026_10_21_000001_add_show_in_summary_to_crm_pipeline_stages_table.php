<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('crm_pipeline_stages', function (Blueprint $table): void {
            // Stages flagged here get a count card at the top of the Leads page.
            $table->boolean('show_in_summary')->default(false)->after('is_lost');
        });
    }

    public function down(): void
    {
        Schema::table('crm_pipeline_stages', function (Blueprint $table): void {
            $table->dropColumn('show_in_summary');
        });
    }
};
