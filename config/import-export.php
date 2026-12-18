<?php

return [
    // Supported: auto | queue | browser. Auto uses a healthy queue worker and otherwise falls back to browser batches.
    'processing_mode' => 'auto',

    // Rows processed per browser/staged batch. The application enforces a safe range of 50 to 1000.
    'rows_per_batch' => 250,

    // Maximum non-empty rows accepted in one import file. Increase when the server has enough memory and execution capacity.
    'max_rows_per_import' => 5000,

    // Translation rows are lightweight and may use a higher limit without changing customer/CRM imports.
    'translation_max_rows_per_import' => 10000,

    // Maximum import upload size in megabytes. The web server and PHP upload limits must be at least this large.
    'max_upload_size_mb' => 10,

    // File formats accepted by both backend validation and the shared import UI.
    'supported_import_formats' => ['xlsx', 'xls', 'csv'],

    // Heavy imports use the bulk lane so normal application jobs are not delayed.
    'import_queue_name' => 'bulk',

    // Exports currently use the normal lane and can be moved independently when needed.
    'export_queue_name' => 'default',

    // Any private disk configured in config/filesystems.php, for example: local | s3.
    'storage_disk' => 'local',

    // A worker heartbeat newer than this value is considered healthy in auto mode.
    'worker_heartbeat_ttl_minutes' => 5,

    // Incomplete operations older than this value are marked failed and their staged files are removed.
    'abandoned_operation_timeout_hours' => 24,

    // Completed/failed operations and their generated files are deleted after this many days.
    'completed_operation_retention_days' => 7,
];
