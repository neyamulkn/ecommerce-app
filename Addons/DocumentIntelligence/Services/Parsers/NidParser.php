<?php

namespace Addons\DocumentIntelligence\Services\Parsers;

class NidParser implements ParserInterface
{
    public function parse(string $rawText): array
    {
        return [
            'name' => $this->match($rawText, '/Name\s*[:\-]?\s*([A-Z][A-Za-z\. ]{2,50})/i'),
            'nid_number' => $this->match($rawText, '/(?:NID|National\s*ID)\s*(?:No\.?|Number)?\s*[:\-]?\s*([0-9]{10,17})/i'),
            'date_of_birth' => $this->match($rawText, '/Date\s*of\s*Birth\s*[:\-]?\s*([0-9]{1,2}[\/\.\-][A-Za-z0-9]{2,9}[\/\.\-][0-9]{2,4})/i'),
            'father_name' => $this->match($rawText, "/Father(?:'s)?\s*Name\s*[:\-]?\s*([A-Z][A-Za-z\. ]{2,50})/i"),
            'mother_name' => $this->match($rawText, "/Mother(?:'s)?\s*Name\s*[:\-]?\s*([A-Z][A-Za-z\. ]{2,50})/i"),
            'address' => $this->match($rawText, '/Address\s*[:\-]?\s*([A-Za-z0-9,\.\-\/ ]{5,120})/i'),
        ];
    }

    private function match(string $text, string $pattern): string
    {
        return preg_match($pattern, $text, $matches) ? trim($matches[1]) : '';
    }
}
