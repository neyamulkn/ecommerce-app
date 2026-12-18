<?php

use Modules\Ecommerce\Models\EcommerceProduct;

return [
    /*
     | Modules whose records can be reviewed through the public API
     | (GET/POST /api/v1/reviews/{module}/{reference}).
     |
     | type:   morph type stored in reviews.reviewable_type
     | status: value of the model's `status` column that makes a record publicly visible
     | path:   public page of a record (path/{slug}), linked from the admin review list
     */
    'modules' => [
        'product' => ['type' => EcommerceProduct::class, 'status' => 'published', 'path' => '/products'],
    ],

    /*
     | Optional per-aspect ratings a reviewer can give next to the overall rating.
     | Stored in reviews.breakdown and averaged in the summary.
     */
    'breakdown_keys' => ['quality', 'value', 'delivery', 'packaging', 'accuracy', 'service'],

    // New reviews wait for approval unless this is switched on.
    'auto_approve' => (bool) env('REVIEWS_AUTO_APPROVE', false),
];
