<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hrm_employee_transfers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('employee_id')->constrained('hrm_employees')->cascadeOnDelete();
            $table->string('type');
            $table->foreignId('from_department_id')->nullable()->constrained('hrm_departments')->nullOnDelete();
            $table->foreignId('to_department_id')->nullable()->constrained('hrm_departments')->nullOnDelete();
            $table->foreignId('from_designation_id')->nullable()->constrained('hrm_designations')->nullOnDelete();
            $table->foreignId('to_designation_id')->nullable()->constrained('hrm_designations')->nullOnDelete();
            $table->date('effective_date');
            $table->text('reason')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['employee_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hrm_employee_transfers');
    }
};
