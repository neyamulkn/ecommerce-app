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
        Schema::create('media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('folder_id')->nullable()->constrained('media_folders')->nullOnDelete();
            $table->foreignId('storage_profile_id')
                ->constrained('media_storage_profiles')
                ->restrictOnDelete();

            $table->string('filename');
            $table->string('original_name');

            $table->string('title')->nullable();
            $table->string('path');
            $table->string('thumbnail_path')->nullable();
            $table->string('disk')->default('public');

            $table->string('mime_type');
            $table->string('size', 15)->nullable();
            $table->unsignedBigInteger('size_bytes')->nullable();
            $table->string('checksum', 64)->nullable()->index();
            $table->integer('width')->nullable();
            $table->integer('height')->nullable();

            $table->string('alt_text')->nullable();
            $table->string('caption')->nullable();
            $table->text('description')->nullable();
            $table->boolean('is_favorite')->default(false)->index();

            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('owner_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('visibility', 20)->default('public')->index();
            $table->boolean('library_visible')->default(false)->index();

            $table->softDeletes();
            $table->timestamps();

            $table->index(['folder_id', 'created_at']);
            $table->index(['filename']);
            $table->index(['folder_id', 'deleted_at', 'created_at'], 'media_folder_trash_created_idx');
            $table->index(['folder_id', 'mime_type'], 'media_folder_mime_idx');
            $table->index(['folder_id', 'is_favorite'], 'media_folder_favorite_idx');
            $table->index(['folder_id', 'size_bytes'], 'media_folder_size_idx');
            $table->index(['deleted_at', 'created_at'], 'media_trash_created_idx');
            $table->index(['checksum', 'deleted_at'], 'media_checksum_trash_idx');
            $table->index(['library_visible', 'uploaded_by'], 'media_library_uploader_idx');
            $table->index(['library_visible', 'owner_user_id'], 'media_library_owner_idx');
            $table->index(['owner_user_id', 'uploaded_by', 'deleted_at', 'id'], 'media_seller_library_idx');
            $table->index(
                ['library_visible', 'deleted_at', 'size_bytes'],
                'media_library_largest_idx',
            );
            $table->index(['storage_profile_id', 'path'], 'media_storage_path_idx');
            $table->index(
                ['folder_id', 'library_visible', 'deleted_at', 'created_at'],
                'media_library_folder_created_idx',
            );
            $table->index(
                ['folder_id', 'library_visible', 'id', 'storage_profile_id'],
                'media_library_storage_move_idx',
            );
            $table->index(
                ['uploaded_by', 'library_visible', 'folder_id', 'deleted_at', 'created_at'],
                'media_uploader_library_folder_idx',
            );
            $table->index(
                ['owner_user_id', 'library_visible', 'folder_id', 'deleted_at', 'created_at'],
                'media_owner_library_folder_idx',
            );

            // Library search; only MySQL has full-text indexes (the SQLite test database does not).
            if (Schema::getConnection()->getDriverName() === 'mysql') {
                $table->fullText(
                    ['original_name', 'title', 'alt_text', 'caption', 'description'],
                    'media_library_search_fulltext',
                );
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('media');
    }
};
