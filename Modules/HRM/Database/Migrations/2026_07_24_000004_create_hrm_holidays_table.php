<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hrm_holidays', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->date('date')->index();
            $table->foreignId('branch_id')->nullable()->constrained('hrm_branches')->nullOnDelete();
            $table->boolean('is_optional')->default(false);
            $table->boolean('is_recurring')->default(false);
            $table->date('end_date')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hrm_holidays');
    }
};
