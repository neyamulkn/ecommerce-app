<?php

use Modules\Ecommerce\Models\EcommerceOrder;

return [
    'name' => 'Ecommerce',
    'settings_ui' => 'modal',
    'settings_page' => null,

    /*
    |--------------------------------------------------------------------------
    | Ecommerce Module Config
    |--------------------------------------------------------------------------
    |
    | Keep fixed developer options here. These values are loaded into Laravel
    | config and can be read with: config('ecommerce.key')
    |
    */
    'features' => [
        'dashboard' => true,
    ],

    /*
    |--------------------------------------------------------------------------
    | Central Notification Events
    |--------------------------------------------------------------------------
    |
    | The core Communication Settings page renders these definitions. Runtime
    | choices are saved centrally; this file only declares labels and defaults.
    |
    */
    'notification_events' => [
        'label' => 'Ecommerce',
        'description' => 'Order, payment, fulfillment and return updates.',
        'groups' => [
            [
                'id' => 'orders',
                'label' => 'Orders',
                'description' => 'Order creation, confirmation, completion and cancellation updates.',
                'sections' => [
                    [
                        'label' => 'Admin & Staff',
                        'description' => 'Alerts team members who can manage orders.',
                        'events' => [
                            ['id' => 'new_order', 'label' => 'New order placed', 'description' => 'A customer or guest places a new order.', 'channels' => ['email' => true, 'sms' => false]],
                        ],
                    ],
                    [
                        'label' => 'Customer',
                        'description' => 'Keeps customers informed about their order progress.',
                        'events' => [
                            ['id' => 'order_received', 'label' => 'Order received', 'description' => 'Confirms that the order was placed successfully.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'confirmed', 'label' => 'Order confirmed', 'description' => 'The store accepts and confirms the order.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'completed', 'label' => 'Order completed', 'description' => 'The order is completed without a shipment workflow.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'cancelled', 'label' => 'Order cancelled', 'description' => 'The order is cancelled by the customer or store.', 'channels' => ['email' => true, 'sms' => false]],
                        ],
                    ],
                ],
            ],
            [
                'id' => 'payments',
                'label' => 'Payments',
                'description' => 'Payment submission, verification, collection and refund updates.',
                'sections' => [
                    [
                        'label' => 'Admin & Staff',
                        'description' => 'Alerts team members who review payments.',
                        'events' => [
                            ['id' => 'details_submitted_team', 'label' => 'Payment details submitted', 'description' => 'A customer submits offline payment information for review.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'online_attention_team', 'label' => 'Online payment needs attention', 'description' => 'Money arrived online for a cancelled or already paid order, or a refund was refused.', 'channels' => ['email' => true, 'sms' => false]],
                        ],
                    ],
                    [
                        'label' => 'Customer',
                        'description' => 'Confirms important payment decisions to the customer.',
                        'events' => [
                            ['id' => 'details_submitted_customer', 'label' => 'Payment details received', 'description' => 'Submitted payment information is awaiting review.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'verified', 'label' => 'Payment verified', 'description' => 'The submitted payment is accepted.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'rejected', 'label' => 'Payment needs attention', 'description' => 'The submitted payment could not be verified.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'received', 'label' => 'Payment received', 'description' => 'A full or partial order payment is recorded.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'cancelled', 'label' => 'Payment record cancelled', 'description' => 'A recorded payment is cancelled and the balance changes.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'refunded', 'label' => 'Refund recorded', 'description' => 'A full or partial payment refund is recorded.', 'channels' => ['email' => true, 'sms' => false]],
                        ],
                    ],
                ],
            ],
            [
                'id' => 'fulfillment',
                'label' => 'Fulfillment',
                'description' => 'Staff assignment, preparation, shipping and delivery updates.',
                'sections' => [
                    [
                        'label' => 'Admin & Staff',
                        'description' => 'Notifies the staff member responsible for an order.',
                        'events' => [
                            ['id' => 'staff_assigned', 'label' => 'Order assigned', 'description' => 'An order is assigned to a staff member.', 'channels' => ['email' => false, 'sms' => false]],
                        ],
                    ],
                    [
                        'label' => 'Customer',
                        'description' => 'Shares useful shipment progress without unnecessary messages.',
                        'events' => [
                            ['id' => 'processing', 'label' => 'Preparing order', 'description' => 'A shipment starts being prepared.', 'channels' => ['email' => false, 'sms' => false]],
                            ['id' => 'ready_to_ship', 'label' => 'Ready to ship', 'description' => 'A shipment is packed and ready for courier handover.', 'channels' => ['email' => false, 'sms' => false]],
                            ['id' => 'shipped', 'label' => 'Order shipped', 'description' => 'A shipment leaves the store.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'delivered', 'label' => 'Order delivered', 'description' => 'A shipment is delivered to the customer.', 'channels' => ['email' => true, 'sms' => false]],
                        ],
                    ],
                ],
            ],
            [
                'id' => 'returns',
                'label' => 'Returns',
                'description' => 'Return request, approval, receipt and completion updates.',
                'sections' => [
                    [
                        'label' => 'Admin & Staff',
                        'description' => 'Alerts team members who manage returns.',
                        'events' => [
                            ['id' => 'new_customer_request', 'label' => 'New return request', 'description' => 'A customer submits a return request from their account.', 'channels' => ['email' => true, 'sms' => false]],
                        ],
                    ],
                    [
                        'label' => 'Customer',
                        'description' => 'Keeps customers informed while their return is processed.',
                        'events' => [
                            ['id' => 'request_confirmation', 'label' => 'Request received', 'description' => 'Confirms that the return request was received.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'admin_created', 'label' => 'Return created by staff', 'description' => 'Staff starts a return for the customer.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'approved', 'label' => 'Return approved', 'description' => 'Sends approval and return preparation instructions.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'rejected', 'label' => 'Return declined', 'description' => 'Sends the decision and the reason entered by staff.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'received', 'label' => 'Items received', 'description' => 'Returned items arrived for inspection.', 'channels' => ['email' => true, 'sms' => false]],
                            ['id' => 'completed', 'label' => 'Return completed', 'description' => 'Confirms completion and any recorded refund.', 'channels' => ['email' => true, 'sms' => false]],
                        ],
                    ],
                ],
            ],
        ],
    ],

    'related_records' => [
        'ecommerce_order' => [
            'name' => 'Ecommerce Order',
            'model' => EcommerceOrder::class,
            'related_type' => EcommerceOrder::MORPH_CLASS,
            'financial_source' => true,
            'url' => '/admin/ecommerce/orders?order={id}',
            'search' => ['order_number', 'customer_name', 'customer_email', 'customer_phone', 'status'],
            'label' => ['order_number', 'customer_name'],
            'description' => ['customer_name', 'customer_email', 'customer_phone', 'status'],
        ],
    ],
];
