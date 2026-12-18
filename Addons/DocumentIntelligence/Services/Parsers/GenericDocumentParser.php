<?php

namespace Addons\DocumentIntelligence\Services\Parsers;

use Illuminate\Support\Str;

class GenericDocumentParser implements ParserInterface
{
    public function parse(string $rawText): array
    {
        $fields = [];

        foreach (preg_split('/\r\n|\r|\n/', $rawText) as $line) {
            if (preg_match('/^([A-Za-z][A-Za-z \/]{1,30}):\s*(.+)$/', trim($line), $matches)) {
                $key = Str::slug(trim($matches[1]), '_');

                if ($key !== '' && ! isset($fields[$key])) {
                    $fields[$key] = trim($matches[2]);
                }
            }
        }

        return [
            'fields' => $fields,
        ];
    }
}
