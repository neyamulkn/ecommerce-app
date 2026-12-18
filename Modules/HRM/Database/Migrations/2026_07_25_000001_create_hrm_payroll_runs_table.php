<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hrm_payroll_runs', function (Blueprint $table): void {
            $table->id();
            $table->unsignedSmallInteger('month');
            $table->unsignedSmallInteger('year');
            $table->string('status')->default('draft')->index();
            $table->decimal('total_gross', 14, 2)->default(0);
            $table->decimal('total_deductions', 14, 2)->default(0);
            $table->decimal('total_net', 14, 2)->default(0);
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('paid_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('paid_at')->nullable();
            $table->foreignId('expense_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('frequency')->default('monthly');
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->text('review_comment')->nullable();
            $table->timestamps();

            $table->unique(['frequency', 'period_start', 'period_end'], 'hrm_payroll_runs_period_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hrm_payroll_runs');
    }
};
