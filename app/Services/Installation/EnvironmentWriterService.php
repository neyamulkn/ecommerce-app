<?php

namespace App\Services\Installation;

use App\Support\Runtime\LocalInstallMode;
use Illuminate\Support\Facades\Artisan;
use PDO;
use PDOException;
use RuntimeException;

class EnvironmentWriterService
{
    public function testDatabase(array $database): void
    {
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
            $database['host'],
            (int) $database['port'],
            $database['database'],
        );

        try {
            new PDO($dsn, $database['username'], $database['password'] ?? '', [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_TIMEOUT => 5,
            ]);
        } catch (PDOException) {
            throw new RuntimeException('Database connection failed. Check the host, database name, username, and password.');
        }
    }

    public function writeApplicationConfiguration(array $data): void
    {
        // A local install (no license) stays a local development site.
        $local = LocalInstallMode::enabled();

        $this->write([
            'APP_NAME' => $data['app_name'],
            'APP_ENV' => $local ? 'local' : 'production',
            'APP_DEBUG' => $local ? 'true' : 'false',
            'APP_URL' => rtrim($data['app_url'], '/'),
            'DB_CONNECTION' => 'mysql',
            'DB_HOST' => $data['db_host'],
            'DB_PORT' => (string) $data['db_port'],
            'DB_DATABASE' => $data['db_database'],
            'DB_USERNAME' => $data['db_username'],
            'DB_PASSWORD' => $data['db_password'] ?? '',
        ]);

        Artisan::call('config:clear');
    }

    private function write(array $values): void
    {
        $path = base_path('.env');

        if (! is_file($path) || ! is_writable($path)) {
            throw new RuntimeException('The .env file is missing or not writable.');
        }

        $contents = (string) file_get_contents($path);

        foreach ($values as $key => $value) {
            $line = $key.'='.$this->escape((string) $value);
            $pattern = '/^'.preg_quote($key, '/').'=.*$/m';

            if (preg_match($pattern, $contents) === 1) {
                $contents = (string) preg_replace($pattern, $line, $contents, 1);
            } else {
                $contents = rtrim($contents).PHP_EOL.$line.PHP_EOL;
            }
        }

        if (file_put_contents($path, $contents, LOCK_EX) === false) {
            throw new RuntimeException('The environment configuration could not be saved.');
        }
    }

    private function escape(string $value): string
    {
        if (str_contains($value, "\n") || str_contains($value, "\r")) {
            throw new RuntimeException('Environment values cannot contain line breaks.');
        }

        return '"'.addcslashes($value, '\\"').'"';
    }
}
