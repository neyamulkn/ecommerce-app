<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('builder_templates', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('module', 100);
            $table->string('context', 100);
            $table->string('locale', 10)->default('en');
            $table->string('theme', 100)->default('default'); // layout of one theme; see ActiveThemeScope
            $table->string('status', 30)->default('active')->index();
            $table->boolean('is_system')->default(true);
            $table->timestamp('published_at')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['module', 'context', 'locale', 'theme'], 'builder_templates_module_context_locale_theme_unique');
            $table->index(['context', 'status']);
        });

        Schema::create('builder_template_sections', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('builder_template_id')
                ->constrained('builder_templates')
                ->cascadeOnDelete();
            $table->string('scope_type', 30)->default('template');
            $table->string('entity_type', 100)->nullable();
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->string('section_key', 100);
            $table->json('published_data')->nullable();
            $table->unsignedInteger('published_sort_order')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(
                ['builder_template_id', 'scope_type', 'entity_type', 'entity_id', 'section_key'],
                'builder_template_sections_owner_key_unique'
            );
            $table->index(
                ['builder_template_id', 'scope_type', 'published_sort_order'],
                'builder_template_sections_template_scope_order_index'
            );
            $table->index(
                ['entity_type', 'entity_id', 'scope_type'],
                'builder_template_sections_entity_scope_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('builder_template_sections');
        Schema::dropIfExists('builder_templates');
    }
};
