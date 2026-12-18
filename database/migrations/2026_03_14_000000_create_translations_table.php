<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up()
    {
        Schema::create('translations', function (Blueprint $table) {
            $table->id();
            $table->string('locale', 10);
            $table->string('group')->nullable(); // system, widget, page, etc.
            $table->string('key');
            $table->text('value')->nullable();
            $table->timestamps();
            $table->unique(['locale','group','key']);

            $table->index(['key', 'locale'], 'translations_key_locale_index');
            $table->index(['group', 'key'], 'translations_group_key_index');
        });
    }

    public function down()
    {
        Schema::dropIfExists('translations');
    }
};
