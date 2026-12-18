<?php

namespace Addons\DocumentIntelligence\Services\Parsers;

class DrivingLicenseParser implements ParserInterface
{
    public function parse(string $rawText): array
    {
        return [
            'name' => $this->match($rawText, '/Name\s*[:\-]?\s*([A-Z][A-Za-z\. ]{2,50})/i'),
            'license_number' => $this->match($rawText, '/(?:DL|License|Licence)\s*(?:No\.?|Number)?\s*[:\-]?\s*([A-Z0-9\-]{6,20})/i'),
            'issue_date' => $this->match($rawText, '/(?:Date\s*of\s*)?Issue(?:d)?\s*[:\-]?\s*([0-9]{1,2}[\/\.\-][0-9]{1,2}[\/\.\-][0-9]{2,4})/i'),
            'expiry_date' => $this->match($rawText, '/(?:Date\s*of\s*)?Expiry\s*[:\-]?\s*([0-9]{1,2}[\/\.\-][0-9]{1,2}[\/\.\-][0-9]{2,4})/i'),
            'date_of_birth' => $this->match($rawText, '/Date\s*of\s*Birth\s*[:\-]?\s*([0-9]{1,2}[\/\.\-][0-9]{1,2}[\/\.\-][0-9]{2,4})/i'),
            'address' => $this->match($rawText, '/Address\s*[:\-]?\s*([A-Za-z0-9,\.\-\/ ]{5,120})/i'),
        ];
    }

    private function match(string $text, string $pattern): string
    {
        return preg_match($pattern, $text, $matches) ? trim($matches[1]) : '';
    }
}
