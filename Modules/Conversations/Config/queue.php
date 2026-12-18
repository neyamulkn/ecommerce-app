<?php

return [
    [
        'feature_key' => 'conversation_messages',
        'feature_name' => 'Conversation Messages',
        'job_class' => 'Modules\\Conversations\\Jobs\\SendMessageJob',
        'queue_name' => 'high',
        'priority' => 'high',
        'tries' => 3,
        'timeout' => 30,
        'backoff_seconds' => 30,
    ],
    [
        'feature_key' => 'conversation_webhooks',
        'feature_name' => 'Conversation Webhooks',
        'job_class' => 'Modules\\Conversations\\Jobs\\ProcessWebhookEventJob',
        'queue_name' => 'high',
        'priority' => 'high',
        'tries' => 5,
        'timeout' => 60,
        'backoff_seconds' => 30,
    ],
];
