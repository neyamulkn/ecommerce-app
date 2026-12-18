<?php

return [
    'enabled' => true,
    'provider' => 'tesseract',
    'tesseract_path' => 'tesseract',
    'language' => 'eng+ben',
    'enabled_document_types' => ['passport', 'nid', 'driving_license', 'generic'],
    'confidence_threshold' => 80,
    'manual_review_required' => true,
    'auto_fill_enabled' => true,
    'store_raw_text' => true,
    'store_ocr_logs' => true,
];
