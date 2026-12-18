<?php

use Modules\OffersPromotions\OfferTypes\BundleOfferHandler;
use Modules\OffersPromotions\OfferTypes\CashbackHandler;
use Modules\OffersPromotions\OfferTypes\FreeShippingHandler;
use Modules\OffersPromotions\OfferTypes\ItemRewardHandler;
use Modules\OffersPromotions\OfferTypes\QuantityDiscountHandler;
use Modules\OffersPromotions\OfferTypes\StandardOfferHandler;
use Modules\OffersPromotions\OfferTypes\TieredDiscountHandler;

return [
    'name' => 'Offers & Promotions',
    'settings_ui' => 'none',
    'settings_page' => null,

    /*
    |--------------------------------------------------------------------------
    | Offers & Promotions Module Config
    |--------------------------------------------------------------------------
    |
    | Keep fixed developer options here. These values are loaded into Laravel
    | config and can be read with: config('offers-promotions.key')
    |
    */
    'features' => [
        'dashboard' => true,
    ],

    'benefit_types' => [
        'percentage_discount' => ['handler' => StandardOfferHandler::class, 'label' => 'Percentage discount', 'description' => 'Take a percentage off matching products.', 'family' => 'product_price', 'pricing_mode' => 'automatic', 'discount_type' => 'percentage', 'icon' => 'BadgePercent', 'checkout_enabled' => true],
        'flat_discount' => ['handler' => StandardOfferHandler::class, 'label' => 'Flat discount', 'description' => 'Take a fixed amount off each matching product.', 'family' => 'product_price', 'pricing_mode' => 'automatic', 'discount_type' => 'fixed', 'icon' => 'BadgeDollarSign', 'checkout_enabled' => true],
        'fixed_price' => ['handler' => StandardOfferHandler::class, 'label' => 'Special product price', 'description' => 'Sell matching products at a fixed price.', 'family' => 'product_price', 'pricing_mode' => 'fixed_price', 'icon' => 'Tag', 'checkout_enabled' => true],
        'price_range' => ['handler' => StandardOfferHandler::class, 'label' => 'Product price range', 'description' => 'Set each product price inside an allowed range.', 'family' => 'product_price', 'pricing_mode' => 'price_range', 'icon' => 'SlidersHorizontal', 'checkout_enabled' => true],
        'discount_range' => ['handler' => StandardOfferHandler::class, 'label' => 'Product discount range', 'description' => 'Set each product discount inside an allowed range.', 'family' => 'product_price', 'pricing_mode' => 'discount_range', 'icon' => 'Percent', 'checkout_enabled' => true],
        'bundle_price' => ['handler' => BundleOfferHandler::class, 'label' => 'Bundle price', 'description' => 'Sell an exact group of products for one total price.', 'family' => 'bundle', 'pricing_mode' => 'automatic', 'icon' => 'PackageOpen', 'checkout_enabled' => true, 'settings_fields' => [
            ['key' => 'minimum_products', 'label' => 'Required different products', 'type' => 'number', 'min' => 2, 'required' => true],
            ['key' => 'bundle_price', 'label' => 'Bundle total price', 'type' => 'number', 'min' => 0.01, 'required' => true],
        ]],
        'spend_save' => ['handler' => StandardOfferHandler::class, 'label' => 'Spend & Save', 'description' => 'Give a discount after the qualifying subtotal reaches a minimum.', 'family' => 'cart_discount', 'pricing_mode' => 'automatic', 'icon' => 'ShoppingCart', 'checkout_enabled' => true],
        'quantity_discount' => ['handler' => QuantityDiscountHandler::class, 'label' => 'Quantity discount', 'description' => 'Give a discount after enough matching items are added.', 'family' => 'cart_discount', 'pricing_mode' => 'automatic', 'icon' => 'Boxes', 'checkout_enabled' => true, 'settings_fields' => [
            ['key' => 'minimum_quantity', 'label' => 'Minimum qualifying quantity', 'type' => 'number', 'min' => 2, 'required' => true],
        ]],
        'tiered_discount' => ['handler' => TieredDiscountHandler::class, 'label' => 'Tiered quantity discount', 'description' => 'Increase the discount when customers buy more matching items.', 'family' => 'cart_discount', 'pricing_mode' => 'automatic', 'icon' => 'Layers', 'checkout_enabled' => true],
        'buy_x_get_y' => ['handler' => ItemRewardHandler::class, 'label' => 'Buy X Get Y', 'description' => 'Reward qualifying purchases with free or discounted items.', 'family' => 'item_reward', 'pricing_mode' => 'automatic', 'icon' => 'Gift', 'checkout_enabled' => true],
        'cross_sell' => ['handler' => ItemRewardHandler::class, 'label' => 'Cross-sell deal', 'description' => 'Discount selected add-on products when customers buy qualifying products.', 'family' => 'item_reward', 'pricing_mode' => 'automatic', 'icon' => 'ArrowRightLeft', 'checkout_enabled' => true],
        'free_shipping' => ['handler' => FreeShippingHandler::class, 'label' => 'Free shipping', 'description' => 'Waive all or part of the eligible shipping charge.', 'family' => 'shipping', 'pricing_mode' => 'automatic', 'icon' => 'Truck', 'checkout_enabled' => true],
        'free_gift' => ['handler' => ItemRewardHandler::class, 'label' => 'Free gift', 'description' => 'Give selected products free after the minimum purchase is reached.', 'family' => 'item_reward', 'pricing_mode' => 'automatic', 'icon' => 'Gift', 'checkout_enabled' => true],
        'cashback' => ['handler' => CashbackHandler::class, 'label' => 'Cashback', 'description' => 'Credit Store Credit after an eligible paid order is completed.', 'family' => 'post_order', 'pricing_mode' => 'automatic', 'icon' => 'WalletCards', 'checkout_enabled' => true],
    ],

    'sale_modes' => [
        [
            'value' => 'standard',
            'label' => 'Standard Offer',
            'description' => 'A regular or scheduled offer without urgency or clearance behavior.',
            'behaviors' => [
                'Start time is required; end time is optional.',
                'No additional setup is required.',
            ],
            'recommended_benefits' => [
                'percentage_discount', 'flat_discount', 'fixed_price', 'price_range',
                'discount_range', 'bundle_price', 'spend_save', 'quantity_discount',
                'tiered_discount', 'buy_x_get_y', 'cross_sell', 'free_shipping',
                'free_gift', 'cashback',
            ],
        ],
        [
            'value' => 'flash',
            'label' => 'Flash Sale',
            'description' => 'A short-time deal with urgency and an automatic countdown.',
            'behaviors' => [
                'Start and end times are required.',
                'Countdown and Flash Sale badge are enabled automatically.',
                'Set offer quantity per product after saving.',
            ],
            'recommended_benefits' => [
                'percentage_discount', 'flat_discount', 'fixed_price', 'price_range',
                'discount_range', 'quantity_discount', 'tiered_discount', 'buy_x_get_y',
                'bundle_price', 'free_gift',
            ],
        ],
        [
            'value' => 'clearance',
            'label' => 'Clearance Sale',
            'description' => 'Reduce prices to clear remaining or seasonal stock.',
            'behaviors' => [
                'Start time is required; end time is optional.',
                'Clearance badge is enabled automatically.',
                'Allocate clearance quantity per product after saving.',
            ],
            'recommended_benefits' => [
                'percentage_discount', 'flat_discount', 'fixed_price', 'price_range',
                'discount_range', 'quantity_discount', 'tiered_discount',
            ],
        ],
    ],

];
