<?php

use Addons\DocumentIntelligence\Services\Parsers\DrivingLicenseParser;
use Addons\DocumentIntelligence\Services\Parsers\GenericDocumentParser;
use Addons\DocumentIntelligence\Services\Parsers\NidParser;
use Addons\DocumentIntelligence\Services\Parsers\PassportParser;

return [
    'document_types' => [
        'passport' => 'Passport',
        'nid' => 'National ID',
        'driving_license' => 'Driving License',
        'generic' => 'Generic Document',
    ],

    'parsers' => [
        'passport' => PassportParser::class,
        'nid' => NidParser::class,
        'driving_license' => DrivingLicenseParser::class,
        'generic' => GenericDocumentParser::class,
    ],

    'modules' => [
        'crm' => 'CRM',
        'ecommerce' => 'Ecommerce',
    ],

    // "Available" providers can be selected and used today. The rest are shown in the
    // Settings UI as a roadmap ("Coming Soon") so the settings shape never has to change
    // when a new provider is wired up - only its `available` flag flips to true.
    'providers' => [
        'tesseract' => ['label' => 'Tesseract (self-hosted)', 'available' => true],
        'google_vision' => ['label' => 'Google Vision', 'available' => false],
        'azure' => ['label' => 'Azure AI Vision', 'available' => false],
        'aws' => ['label' => 'AWS Textract', 'available' => false],
        'custom' => ['label' => 'Custom Provider', 'available' => false],
    ],

    // Optional fixed Tesseract binary for this server (used after the OCR Settings path, before auto-detect).
    // Usually not needed: TesseractLocator also finds it on the PATH or in the usual install folders.
    'tesseract_path' => env('TESSERACT_PATH'),

    'upload' => [
        'mimes' => ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'tiff', 'pdf'],
        'max_kb' => 10240,
    ],
];
