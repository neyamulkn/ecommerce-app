<?php

namespace App\Services;

use Illuminate\Support\Facades\File;
use RuntimeException;

class UpdateOperationLock
{
    public function run(callable $operation): mixed
    {
        $directory = storage_path('app/updates');
        File::ensureDirectoryExists($directory);
        $lock = @fopen($directory.'/update.lock', 'c');
        if ($lock === false) {
            throw new RuntimeException('Unable to acquire the recovery lock. Check storage permissions.');
        }
        if (! flock($lock, LOCK_EX | LOCK_NB)) {
            fclose($lock);
            throw new RuntimeException('Another update or database restore is already in progress. Please wait.');
        }
        try {
            return $operation();
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}
