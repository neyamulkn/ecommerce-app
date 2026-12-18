<?php

namespace Addons\EcommerceB2BWholesale\Providers;

use Addons\EcommerceB2BWholesale\Services\B2BCustomerGroupMatcher;
use Addons\EcommerceB2BWholesale\Services\ProductPricingValidationService;
use Addons\EcommerceB2BWholesale\Services\StorefrontB2BPricingService;
use App\Models\Customer;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Validator;
use Modules\Ecommerce\Models\EcommerceProduct;

class EcommerceB2BWholesaleServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'ecommerce-b2b-wholesale');
    }

    public function boot(): void
    {
        Route::middleware('api')
            ->prefix('api/v1')
            ->group(__DIR__.'/../Routes/api.php');

        Event::listen('eloquent.saved: '.Customer::class, function (Customer $customer): void {
            app(B2BCustomerGroupMatcher::class)->syncCustomer($customer);
        });

        Event::listen(
            'ecommerce.product.validating',
            function (Validator $validator, array $product): void {
                app(ProductPricingValidationService::class)->validate($validator, $product);
            },
        );

        Event::listen('seller.product.validating', function (Validator $validator, array $product): void {
            foreach ((array) data_get($product, 'extensions.ecommerce-b2b-wholesale.rules', []) as $index => $rule) {
                if (in_array($rule['audience_type'] ?? null, ['customer_group', 'customer'], true)) {
                    $validator->errors()->add(
                        "extensions.ecommerce-b2b-wholesale.rules.{$index}.audience_type",
                        'Seller pricing can target everyone or approved B2B customers only.',
                    );
                }
            }
        });

        Event::listen(
            'ecommerce.storefront.product.extensions',
            function (EcommerceProduct $product, Request $request): array {
                return app(StorefrontB2BPricingService::class)->forProduct($product, $request);
            },
        );

        Event::listen(
            'ecommerce.storefront.products.extensions',
            function (
                Collection $products,
                Request $request,
                bool $includeDetails,
                ?Customer $customer = null,
            ): array {
                return app(StorefrontB2BPricingService::class)->forProducts(
                    $products,
                    $request,
                    $includeDetails,
                    $customer,
                );
            },
        );
    }
}
