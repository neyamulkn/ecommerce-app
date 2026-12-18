<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * How a menu shows its sub-menus: null opens them in the sidebar (default);
     * "tabs" makes the sidebar entry a plain link and shows the sub-menus as a row
     * of tabs under the top bar on that menu's pages.
     */
    public function up(): void
    {
        if (Schema::hasColumn('modules', 'submenu_layout')) {
            return;
        }

        Schema::table('modules', function (Blueprint $table): void {
            $table->string('submenu_layout', 20)->nullable()->after('show_in_sidebar');
        });
    }

    public function down(): void
    {
        if (! Schema::hasColumn('modules', 'submenu_layout')) {
            return;
        }

        Schema::table('modules', function (Blueprint $table): void {
            $table->dropColumn('submenu_layout');
        });
    }
};
