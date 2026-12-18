<?php

$portalUrl = 'https://portal.egenslab.com';
$installationApiUrl = rtrim($portalUrl, '/').'/api/v1/installations';

return [
    'enabled' => true,
    // Development only: install local modules/addons without a license check. Ignored outside APP_ENV=local.
    // TODO: set back to false when development is finished.
    'skip_package_license_check' => true,
    // Development only: run the installer and the site without a license (no License step). Ignored outside APP_ENV=local.
    'local_install_without_license' => (bool) env('RUNTIME_LOCAL_INSTALL', false),
    'product_slug' => 'travelsuiteerp',
    'product_name' => 'Ecommerce ERP',
    'product_logo_path' => 'product-logo.svg',
    'release' => (string) env('APP_VERSION', '1.0.0'),
    'portal_url' => $portalUrl,
    'authority_url' => $installationApiUrl.'/activate',
    'authority_public_key' => 'LS0tLS1CRUdJTiBQVUJMSUMgS0VZLS0tLS0KTUlJQm9qQU5CZ2txaGtpRzl3MEJBUUVGQUFPQ0FZOEFNSUlCaWdLQ0FZRUF4djdONDRTQ0pub1I3M3RpZHE0Ygo0dmdhaWgxZXB1NXBPcXRNblBFMGlWN1hTT1J3d0lHd0M0MG5nZjE2eXlNSFlxMlBYWHV3TTZ1ZjhUMTFCTERLCnFTcjdQR0JNWjIzUWFZV2FXRVdLNVJxL1VWZ2Y4K0V4TU1MOEYwVVNadjBGc0Y0UjV4NEdZTVJQNXdndTNBRWcKNDFHY3Z4c1dBcERmNHhpUVR1OWdIOXdERzZUc3JMc2duNEw0ZU8vSEFtSStSRE1PSlhPek5UZERiN2pKdjN6bwpCK1BDbmFuRDM0M2dBUWxYcXVTYmFSYmZlbkJNTTJEOFVMSjdiQjVGTnJKMEU4aFAyN2kwS0lOZE5SbFdtbjg4CklxMFRidzZLWk9Oc1hlOTZISmphaW1SQXZjZnFTTkR5UGt6OEJhNU01VnpPbzdQM3Q1eUp1Uzk2Rkh5c244NnQKZ1ZrdFQ5QytuY3BZRUVoc0pFd2VDYnJmRTh2QkNaZjhiaDc1UENlMmwyd0ZvZ2gzYkJDemZwNFdrRmpEVkNGcwpTSERTaEFaZzVwWFB1WjRmSno2ZDk5K0JBODV0QUc3ZnJRNE5ta2RaNVNML2g3RHpIVStIelI4cWcrSGtMcG1YCjcxRGx4a0tHQlVycG0wZ3h1aEpSMC9KLzkrdHJCeXpzVEI0Z2p1K1dZaHg5QWdNQkFBRT0KLS0tLS1FTkQgUFVCTElDIEtFWS0tLS0tCg==',
    'authority_timeout' => 20,
    'authority_key_id' => 'k1',
    'authority_public_keys' => [], // ['k2' => 'base64-encoded PEM public key']
    'heartbeat_url' => $installationApiUrl.'/heartbeat',
    'completion_url' => $installationApiUrl.'/complete',
    'deactivation_url' => $installationApiUrl.'/deactivate',
    'catalog_url' => $installationApiUrl.'/catalog/modules',
    'package_claim_url' => $installationApiUrl.'/catalog/packages',
    'heartbeat_connect_timeout' => 3,
    'heartbeat_timeout' => 5,
    'heartbeat_interval_hours' => 12,
    'certificate_grace_hours' => 72,

    'state_path' => storage_path('app/.runtime/state.json'),
];
