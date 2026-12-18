<?php

return [
    [
        'feature_key' => 'marketing_campaign',
        'feature_name' => 'Marketing Campaign',
        'job_class' => 'Modules\\Marketing\\Jobs\\DispatchMarketingCampaign',
        'queue_name' => 'bulk',
        'priority' => 'custom',
        'tries' => 3,
        'timeout' => 900,
        'backoff_seconds' => 60,
    ],
];
