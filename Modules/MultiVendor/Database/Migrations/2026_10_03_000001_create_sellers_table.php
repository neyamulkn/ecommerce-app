<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sellers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->restrictOnDelete();
            $table->string('display_name');
            $table->string('slug')->unique();
            $table->string('contact_email')->nullable();
            $table->string('contact_phone', 30)->nullable();
            $table->string('status', 20)->default('active');
            $table->timestamps();
            $table->softDeletes();
            $table->index(['display_name', 'id']);
            $table->index(['status', 'display_name', 'id']);
        });

        Schema::create('seller_commission_rules', function (Blueprint $table): void {
            $table->id();
            $table->string('scope', 50);
            $table->foreignId('seller_id')->nullable()->constrained('sellers')->cascadeOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('categories')->cascadeOnDelete();
            $table->string('name');
            $table->string('calculation_type', 50)->nullable();
            $table->decimal('percentage_rate', 7, 4)->nullable();
            $table->decimal('fixed_amount', 14, 2)->nullable();
            $table->json('configuration')->nullable();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['scope', 'is_active', 'starts_at', 'ends_at'], 'seller_commission_scope_active');
            $table->index(['seller_id', 'scope', 'is_active'], 'seller_commission_seller_lookup');
            $table->index(['category_id', 'scope', 'is_active'], 'seller_commission_category_lookup');
        });

        Schema::create('seller_commission_price_bands', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('commission_rule_id')->constrained('seller_commission_rules')->cascadeOnDelete();
            $table->decimal('minimum_amount', 14, 2)->default(0);
            $table->decimal('maximum_amount', 14, 2)->nullable();
            $table->string('calculation_type', 50);
            $table->decimal('percentage_rate', 7, 4)->nullable();
            $table->decimal('fixed_amount', 14, 2)->nullable();
            $table->timestamps();

            $table->index(
                ['commission_rule_id', 'minimum_amount', 'maximum_amount'],
                'seller_commission_band_lookup',
            );
        });

        Schema::table('ecommerce_products', function (Blueprint $table): void {
            $table->foreignId('seller_id')->nullable()->constrained('sellers')->nullOnDelete();
            $table->index(['seller_id', 'status', 'id']);
        });

        Schema::create('seller_orders', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->constrained('ecommerce_orders')->cascadeOnDelete();
            $table->foreignId('seller_id')->constrained('sellers')->restrictOnDelete();
            $table->string('seller_order_number', 80)->unique();
            $table->string('status', 30)->default('pending');
            $table->string('currency', 10);
            $table->decimal('items_subtotal', 14, 2)->default(0);
            $table->decimal('discount_total', 14, 2)->default(0);
            $table->decimal('grand_total', 14, 2)->default(0);
            $table->decimal('commission_total', 14, 2)->default(0);
            $table->decimal('seller_net_total', 14, 2)->default(0);
            $table->unsignedInteger('item_count')->default(0);
            $table->unsignedInteger('quantity_total')->default(0);
            $table->timestamp('placed_at')->nullable();
            $table->timestamps();

            $table->unique(['order_id', 'seller_id']);
            $table->index(['seller_id', 'status', 'id']);
            $table->index(['seller_id', 'placed_at', 'id']);
        });

        Schema::table('ecommerce_order_items', function (Blueprint $table): void {
            $table->foreignId('seller_id')->nullable()->after('order_id')->constrained('sellers')->restrictOnDelete();
            $table->foreignId('seller_order_id')->nullable()->after('seller_id')->constrained('seller_orders')->nullOnDelete();
            $table->foreignId('seller_commission_rule_id')
                ->nullable()
                ->after('seller_order_id')
                ->constrained('seller_commission_rules')
                ->nullOnDelete();
            $table->string('seller_commission_scope', 50)->nullable()->after('seller_commission_rule_id');
            $table->string('seller_commission_calculation_type', 50)->nullable()->after('seller_commission_scope');
            $table->decimal('seller_commissionable_amount', 14, 2)->default(0)->after('seller_commission_calculation_type');
            $table->decimal('seller_base_commission_rate', 7, 4)->nullable()->after('seller_commissionable_amount');
            $table->decimal('seller_base_fixed_commission', 14, 2)->nullable()->after('seller_base_commission_rate');
            $table->decimal('seller_base_commission_amount', 14, 2)->default(0)->after('seller_base_fixed_commission');
            $table->string('seller_commission_benefit_source_type', 50)->nullable()->after('seller_base_commission_amount');
            $table->unsignedBigInteger('seller_commission_benefit_source_id')->nullable()->after('seller_commission_benefit_source_type');
            $table->string('seller_commission_benefit_behavior', 30)->default('normal')->after('seller_commission_benefit_source_id');
            $table->decimal('seller_commission_benefit_value', 7, 4)->nullable()->after('seller_commission_benefit_behavior');
            $table->decimal('seller_commission_adjustment_amount', 14, 2)->default(0)->after('seller_commission_benefit_value');
            $table->decimal('seller_final_commission_rate', 7, 4)->nullable()->after('seller_commission_adjustment_amount');
            $table->decimal('seller_commission_amount', 14, 2)->default(0)->after('seller_final_commission_rate');
            $table->decimal('seller_discount_amount', 14, 2)->default(0)->after('seller_commission_amount');
            $table->decimal('platform_discount_amount', 14, 2)->default(0)->after('seller_discount_amount');
            $table->decimal('seller_net_amount', 14, 2)->default(0)->after('platform_discount_amount');
            $table->json('seller_commission_meta')->nullable()->after('seller_net_amount');
            $table->index(['seller_id', 'order_id', 'id']);
            $table->index(['seller_order_id', 'id']);
        });

        Schema::table('ecommerce_shipments', function (Blueprint $table): void {
            $table->foreignId('seller_order_id')
                ->nullable()
                ->after('order_id')
                ->constrained('seller_orders')
                ->nullOnDelete();
            $table->index(['seller_order_id', 'status', 'id']);
        });

        Schema::table('ecommerce_returns', function (Blueprint $table): void {
            $table->foreignId('seller_order_id')
                ->nullable()
                ->after('order_id')
                ->constrained('seller_orders')
                ->nullOnDelete();
            $table->foreignId('seller_id')
                ->nullable()
                ->after('seller_order_id')
                ->constrained('sellers')
                ->restrictOnDelete();
            $table->uuid('request_group_uuid')->nullable()->after('seller_id');
            $table->index(['seller_id', 'status', 'id']);
            $table->index(['request_group_uuid', 'id']);
        });

        Schema::create('seller_payout_methods', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('seller_id')->constrained('sellers')->cascadeOnDelete();
            $table->string('method_type', 30);
            $table->string('label');
            $table->string('account_name');
            $table->text('details');
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['seller_id', 'is_active', 'id']);
            $table->index(['seller_id', 'is_default']);
        });

        Schema::create('seller_payouts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('seller_id')->constrained('sellers')->restrictOnDelete();
            $table->foreignId('payout_method_id')->nullable()->constrained('seller_payout_methods')->nullOnDelete();
            $table->foreignId('finance_expense_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->foreignId('finance_payment_id')->nullable()->constrained('payment_transactions')->nullOnDelete();
            $table->string('payout_number', 50)->unique();
            $table->string('currency', 10);
            $table->decimal('amount', 14, 2);
            $table->string('status', 20)->default('requested');
            $table->string('payment_method', 50)->nullable();
            $table->string('payment_reference')->nullable();
            $table->text('seller_note')->nullable();
            $table->text('admin_note')->nullable();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('processed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('requested_at');
            $table->timestamp('processed_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['seller_id', 'status', 'id']);
            $table->index(['seller_id', 'id']);
            $table->index(['status', 'requested_at', 'id']);
            $table->index(['finance_expense_id', 'finance_payment_id'], 'seller_payout_finance_links');
        });

        Schema::create('seller_ledger_entries', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('seller_id')->constrained('sellers')->restrictOnDelete();
            $table->foreignId('seller_order_id')->nullable()->constrained('seller_orders')->nullOnDelete();
            $table->foreignId('order_item_id')->nullable()->constrained('ecommerce_order_items')->nullOnDelete();
            $table->foreignId('return_id')->nullable()->constrained('ecommerce_returns')->nullOnDelete();
            $table->foreignId('payout_id')->nullable()->constrained('seller_payouts')->nullOnDelete();
            $table->string('entry_type', 30);
            $table->string('direction', 10);
            $table->string('currency', 10);
            $table->decimal('amount', 14, 2);
            $table->decimal('gross_amount', 14, 2)->default(0);
            $table->decimal('commission_amount', 14, 2)->default(0);
            $table->string('description');
            $table->string('idempotency_key', 120)->unique();
            $table->json('metadata')->nullable();
            $table->timestamp('available_at')->nullable();
            $table->timestamp('occurred_at');
            $table->timestamps();

            $table->index(['seller_id', 'available_at', 'id']);
            $table->index(['seller_id', 'entry_type', 'id']);
            $table->index(['seller_id', 'id']);
            $table->index(['seller_order_id', 'order_item_id']);
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->index(['user_type', 'status', 'name', 'id'], 'users_seller_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('seller_ledger_entries');
        Schema::dropIfExists('seller_payouts');
        Schema::dropIfExists('seller_payout_methods');

        $dropForeignFor = static function (string $tableName, string $column): void {
            $foreign = collect(Schema::getForeignKeys($tableName))
                ->first(fn (array $key): bool => in_array($column, $key['columns'] ?? [], true));
            if ($foreign) {
                Schema::table($tableName, fn (Blueprint $table) => $table->dropForeign($foreign['name']));
            }
        };
        $dropIndex = static function (string $tableName, string $indexName): void {
            if (collect(Schema::getIndexes($tableName))->contains(fn (array $index): bool => $index['name'] === $indexName)) {
                Schema::table($tableName, fn (Blueprint $table) => $table->dropIndex($indexName));
            }
        };
        $dropColumns = static function (string $tableName, array $columns): void {
            $existing = array_values(array_intersect($columns, Schema::getColumnListing($tableName)));
            if ($existing !== []) {
                Schema::table($tableName, fn (Blueprint $table) => $table->dropColumn($existing));
            }
        };

        foreach (['seller_id', 'seller_order_id'] as $column) {
            $dropForeignFor('ecommerce_returns', $column);
        }
        $dropIndex('ecommerce_returns', 'ecommerce_returns_seller_id_status_id_index');
        $dropIndex('ecommerce_returns', 'ecommerce_returns_request_group_uuid_id_index');
        $dropColumns('ecommerce_returns', ['seller_id', 'seller_order_id', 'request_group_uuid']);

        $dropForeignFor('ecommerce_shipments', 'seller_order_id');
        $dropIndex('ecommerce_shipments', 'ecommerce_shipments_seller_order_id_status_id_index');
        $dropColumns('ecommerce_shipments', ['seller_order_id']);

        foreach (['seller_commission_rule_id', 'seller_order_id', 'seller_id'] as $column) {
            $dropForeignFor('ecommerce_order_items', $column);
        }
        $dropIndex('ecommerce_order_items', 'ecommerce_order_items_seller_order_id_id_index');
        $dropIndex('ecommerce_order_items', 'ecommerce_order_items_seller_id_order_id_id_index');
        $dropColumns('ecommerce_order_items', [
            'seller_commission_rule_id',
            'seller_commission_scope',
            'seller_commission_calculation_type',
            'seller_commissionable_amount',
            'seller_base_commission_rate',
            'seller_base_fixed_commission',
            'seller_base_commission_amount',
            'seller_commission_benefit_source_type',
            'seller_commission_benefit_source_id',
            'seller_commission_benefit_behavior',
            'seller_commission_benefit_value',
            'seller_commission_adjustment_amount',
            'seller_final_commission_rate',
            'seller_commission_amount',
            'seller_discount_amount',
            'platform_discount_amount',
            'seller_net_amount',
            'seller_commission_meta',
            'seller_order_id',
            'seller_id',
        ]);

        Schema::dropIfExists('seller_orders');
        Schema::dropIfExists('seller_commission_price_bands');
        Schema::dropIfExists('seller_commission_rules');

        $userIndexExists = collect(Schema::getIndexes('users'))
            ->contains(fn (array $index): bool => $index['name'] === 'users_seller_lookup_idx');
        if ($userIndexExists) {
            Schema::table('users', function (Blueprint $table): void {
                $table->dropIndex('users_seller_lookup_idx');
            });
        }

        $dropForeignFor('ecommerce_products', 'seller_id');
        $dropIndex('ecommerce_products', 'ecommerce_products_seller_id_status_id_index');
        $dropColumns('ecommerce_products', ['seller_id']);

        Schema::dropIfExists('sellers');
    }
};
