<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hrm_employees', function (Blueprint $table): void {
            $table->id();

            // Staff access
            $table->foreignId('user_id')->nullable()->unique()->constrained('users')->nullOnDelete();

            // A. Basic information
            $table->string('employee_number')->unique();
            $table->string('photo')->nullable();
            $table->string('name');
            $table->string('phone')->nullable();
            $table->string('personal_email')->nullable();
            $table->date('date_of_birth')->nullable();
            $table->string('gender')->nullable();
            $table->string('nationality')->nullable();
            $table->string('blood_group')->nullable();
            $table->string('marital_status')->nullable();

            // B. Employment information
            $table->foreignId('department_id')->nullable()->constrained('hrm_departments')->nullOnDelete();
            $table->foreignId('designation_id')->nullable()->constrained('hrm_designations')->nullOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('hrm_branches')->nullOnDelete();
            $table->foreignId('reporting_manager_id')->nullable()->constrained('hrm_employees')->nullOnDelete();
            $table->foreignId('employment_type_id')->nullable()->constrained('hrm_employment_types')->nullOnDelete();
            $table->date('joining_date');
            $table->date('probation_end_date')->nullable();
            $table->date('contract_end_date')->nullable();
            $table->foreignId('shift_id')->nullable()->constrained('hrm_shifts')->nullOnDelete();
            $table->string('work_mode')->default('on_site');
            $table->string('status')->default('active')->index();

            // C. Contact & emergency
            $table->text('present_address')->nullable();
            $table->text('permanent_address')->nullable();
            $table->string('emergency_contact_name')->nullable();
            $table->string('emergency_relationship')->nullable();
            $table->string('emergency_phone')->nullable();

            // D. Salary information
            $table->foreignId('salary_grade_id')->nullable()->constrained('hrm_salary_grades')->nullOnDelete();
            $table->decimal('basic_salary', 12, 2)->default(0);
            $table->json('allowances')->nullable();
            $table->decimal('gross_salary', 12, 2)->default(0);
            $table->string('payment_frequency')->default('monthly');

            // Exit
            $table->timestamp('resigned_at')->nullable();
            $table->string('resignation_reason')->nullable();
            $table->string('termination_reason')->nullable();
            $table->text('exit_note')->nullable();

            $table->softDeletes();
            $table->unsignedBigInteger('present_country_id')->nullable();
            $table->string('present_country')->nullable();
            $table->string('present_state')->nullable();
            $table->string('present_city')->nullable();
            $table->string('present_postal_code', 30)->nullable();
            $table->boolean('same_address')->default(true);
            $table->unsignedBigInteger('permanent_country_id')->nullable();
            $table->string('permanent_country')->nullable();
            $table->string('permanent_state')->nullable();
            $table->string('permanent_city')->nullable();
            $table->string('permanent_postal_code', 30)->nullable();
            $table->string('emergency_whatsapp', 30)->nullable();
            $table->text('emergency_address')->nullable();
            $table->text('emergency_notes')->nullable();
            $table->string('salary_payment_method', 40)->nullable();
            $table->json('salary_payment_details')->nullable();
            $table->timestamps();

            $table->index(['department_id', 'status']);
            $table->index(['branch_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hrm_employees');
    }
};
