<?php

namespace Addons\DocumentIntelligence\Services\Parsers;

use Addons\DocumentIntelligence\Support\IcaoCountries;

/**
 * Prefers decoding the passport bio-page MRZ (2 fixed-width lines at the bottom of the
 * photo page) since it is far more OCR-reliable than free text, then falls back to
 * label-based regex extraction ("Passport No: ...") for fields the MRZ doesn't carry.
 */
class PassportParser implements ParserInterface
{
    private const MONTHS = ['JAN' => 1, 'FEB' => 2, 'MAR' => 3, 'APR' => 4, 'MAY' => 5, 'JUN' => 6, 'JUL' => 7, 'AUG' => 8, 'SEP' => 9, 'OCT' => 10, 'NOV' => 11, 'DEC' => 12];

    /**
     * `unsure` lists the fields worth a second look: a failed MRZ check digit, or a name or date the printed page
     * does not agree with.
     */
    public function parse(string $rawText): array
    {
        $result = $this->emptyResult();
        $mrz = $this->extractMrz($rawText);
        $unsure = [];

        if ($mrz) {
            $unsure = $mrz['unsure'];
            unset($mrz['unsure']);
            $result = array_merge($result, array_filter($mrz, fn ($value) => $value !== ''));
            [$result, $unsure] = $this->checkAgainstPrintedPage($rawText, $result, $unsure);
        }

        return [...array_merge($result, $this->extractLabeledFields($rawText, $result)), 'unsure' => array_values(array_unique($unsure))];
    }

    private function emptyResult(): array
    {
        return [
            'first_name' => '',
            'last_name' => '',
            'passport_number' => '',
            'nationality' => '',
            'date_of_birth' => '',
            'gender' => '',
            'issue_date' => '',
            'expiry_date' => '',
            'place_of_issue' => '',
        ];
    }

    private function extractMrz(string $text): ?array
    {
        $candidates = [];

        foreach (preg_split('/\r\n|\r|\n/', $text) as $line) {
            $clean = strtoupper(preg_replace('/\s+/', '', $line));
            $clean = str_replace(['«', '‹', '{', '}'], '<', $clean);

            if (preg_match('/^P[A-Z<]{1,4}[A-Z<]{3,}/', $clean) && strlen($clean) >= 40) {
                $candidates[] = substr(str_pad($clean, 44, '<'), 0, 44);
            } elseif (preg_match('/^[A-Z0-9<]{38,44}$/', $clean) && preg_match('/[0-9]{6}/', $clean)) {
                $candidates[] = substr(str_pad($clean, 44, '<'), 0, 44);
            }
        }

        foreach ($candidates as $index => $line) {
            if (str_starts_with($line, 'P<') && isset($candidates[$index + 1])) {
                return $this->decodeTd3($line, $candidates[$index + 1]);
            }
        }

        return null;
    }

    /**
     * TD3 (passport) MRZ. Line 2 is read by its shape - nationality, birth date + check, sex, expiry + check - rather
     * than fixed columns, so a dropped or extra character (a missing check digit) does not shift every field. Check
     * digits that fail mark the field unsure. Line 1's names start after the issuing country, unless the country is
     * missing; a name ends at "<<" or at a digit, both OCR noise from the "<" filler.
     */
    private function decodeTd3(string $line1, string $line2): array
    {
        $unsure = [];
        $line2 = rtrim($line2, '<');

        if (preg_match('/^(.*?)([A-Z<]{3})(\d{6})(\d)([MFX<])(\d{6})(\d)/', $line2, $match, PREG_OFFSET_CAPTURE)) {
            [$head, $nationality, $birth, $birthCheck, $sex, $expiry, $expiryCheck] = array_map(fn ($part) => $part[0], array_slice($match, 1));
            $nationality = rtrim($nationality, '<');
            // Number + its check digit is 10 characters; a 9-character head lost the check digit.
            $passportNumber = rtrim(strlen($head) >= 10 ? substr($head, 0, 9) : $head, '<');
            if (strlen($head) >= 10 && ! $this->checkDigitOk(substr($head, 0, 9), $head[9])) {
                $unsure[] = 'passport_number';
            }
            if (! $this->checkDigitOk($birth, $birthCheck)) {
                $unsure[] = 'date_of_birth';
            }
            if (! $this->checkDigitOk($expiry, $expiryCheck)) {
                $unsure[] = 'expiry_date';
            }
        } else {
            $passportNumber = rtrim(substr($line2, 0, 9), '<');
            $nationality = rtrim(substr($line2, 10, 3), '<');
            $birth = substr($line2, 13, 6);
            $sex = substr($line2, 20, 1);
            $expiry = substr($line2, 21, 6);
            $unsure = ['passport_number', 'date_of_birth', 'expiry_date'];
        }

        // Names follow the issuing country (any ICAO code: GBR on a GBD passport, D<< for Germany); when line 1
        // carries no country code at all, they start right after "P<".
        $namesStart = IcaoCountries::valid(substr($line1, 2, 3)) || ! IcaoCountries::valid($nationality) ? 5 : 2;
        $names = preg_split('/\d/', substr($line1, $namesStart), 2)[0];
        [$surname, $given] = array_pad(explode('<<', $names, 2), 2, '');
        [$given, $givenNoisy] = $this->nameFromMrz(explode('<<', $given, 2)[0]);
        [$surname, $surnameNoisy] = $this->nameFromMrz($surname);

        if ($givenNoisy) {
            $unsure[] = 'first_name';
        }
        if ($surnameNoisy || $namesStart === 2) {
            $unsure[] = 'last_name';
        }

        return [
            'first_name' => $given,
            'last_name' => $surname,
            'passport_number' => $passportNumber,
            'nationality' => $nationality,
            'date_of_birth' => $this->decodeDate($birth, false),
            'gender' => $sex === 'M' ? 'male' : ($sex === 'F' ? 'female' : ''),
            'issue_date' => '',
            'expiry_date' => $this->decodeDate($expiry, true),
            'place_of_issue' => '',
            'unsure' => $unsure,
        ];
    }

    /**
     * Words of an MRZ name; trailing one-letter words of the letters OCR makes of "<" (K, L, C, E, S, I, X) are filler.
     *
     * @return array{0: string, 1: bool} the name and whether filler noise was dropped
     */
    private function nameFromMrz(string $part): array
    {
        $words = array_values(array_filter(explode('<', $part), fn (string $word): bool => $word !== ''));
        $kept = $words;

        while (count($kept) > 1 && preg_match('/^[KLCESIX]$/', end($kept))) {
            array_pop($kept);
        }

        return [implode(' ', $kept), count($kept) !== count($words)];
    }

    /** ICAO 9303 check digit: weights 7, 3, 1 over digits, letters (A=10) and filler (0). */
    private function checkDigitOk(string $value, string $digit): bool
    {
        $sum = 0;
        foreach (str_split($value) as $index => $char) {
            $number = ctype_digit($char) ? (int) $char : ($char === '<' ? 0 : ord($char) - 55);
            $sum += $number * [7, 3, 1][$index % 3];
        }

        return (string) ($sum % 10) === $digit;
    }

    /**
     * The MRZ against the printed page: a printed name that is the MRZ name without its spaces (DE LA PAZ for
     * DELAPAZ), or without OCR filler stuck to its end (MICHELLE for MICHELLEK), is the better reading; printed dates
     * that do not include the MRZ date mean the image disagrees with itself, so that date needs a look.
     */
    private function checkAgainstPrintedPage(string $text, array $result, array $unsure): array
    {
        $lines = array_values(array_filter(array_map(fn ($line) => trim(preg_replace('/\s+/', ' ', (string) $line)), preg_split('/\r\n|\r|\n/', $text))));
        $compact = fn (string $value): string => (string) preg_replace('/[^A-Z]/', '', strtoupper($value));

        foreach (['first_name', 'last_name'] as $field) {
            $mrz = $compact($result[$field] ?? '');
            if (strlen($mrz) < 2) {
                continue;
            }
            foreach ($lines as $line) {
                if (! preg_match('/^[A-Za-z][A-Za-z .\'-]{1,60}$/', $line)) {
                    continue;
                }
                $printed = $compact($line);
                if ($printed === $mrz || (strlen($printed) >= 2 && str_starts_with($mrz, $printed) && preg_match('/^[KLCESI]{1,3}$/', substr($mrz, strlen($printed))))) {
                    $result[$field] = strtoupper(trim(str_replace('.', '', $line)));
                    $unsure = array_values(array_diff($unsure, [$field]));
                    break;
                }
            }
        }

        $printedDates = $this->printedDates($text);
        if ($printedDates !== []) {
            foreach (['date_of_birth', 'expiry_date'] as $field) {
                if (($result[$field] ?? '') !== '' && ! in_array($result[$field], $printedDates, true)) {
                    $unsure[] = $field;
                }
            }
        }

        return [$result, $unsure];
    }

    /** Dates printed like "07 Aug 1999" / "07 AUG 99" on the photo page, as Y-m-d. */
    private function printedDates(string $text): array
    {
        preg_match_all('/\b(\d{1,2})\s*([A-Za-z]{3})[A-Za-z]*\s*(\d{4}|\d{2})\b/', $text, $matches, PREG_SET_ORDER);
        $dates = [];

        foreach ($matches as [, $day, $month, $year]) {
            $month = self::MONTHS[strtoupper($month)] ?? null;
            if (! $month || (int) $day < 1 || (int) $day > 31) {
                continue;
            }
            $year = strlen($year) === 2 ? (int) $year + ((int) $year > (int) date('y') + 10 ? 1900 : 2000) : (int) $year;
            $dates[] = sprintf('%04d-%02d-%02d', $year, $month, (int) $day);
        }

        return $dates;
    }

    /** YYMMDD; a birth date is never in the future, an expiry may be up to 20 years ahead. */
    private function decodeDate(string $yymmdd, bool $expiry = false): string
    {
        if (! preg_match('/^\d{6}$/', $yymmdd)) {
            return '';
        }

        $yy = (int) substr($yymmdd, 0, 2);
        $mm = substr($yymmdd, 2, 2);
        $dd = substr($yymmdd, 4, 2);
        $century = $yy > ((int) date('y') + ($expiry ? 20 : 0)) ? 1900 : 2000;

        if ($mm < '01' || $mm > '12' || $dd < '01' || $dd > '31') {
            return '';
        }

        return sprintf('%04d-%s-%s', $century + $yy, $mm, $dd);
    }

    private function extractLabeledFields(string $text, array $current): array
    {
        $patterns = [
            'passport_number' => '/Passport\s*No\.?\s*[:\-]?\s*([A-Z0-9]{6,9})/i',
            'nationality' => '/Nationality\s*[:\-]?\s*([A-Z][A-Za-z]+)/i',
            'date_of_birth' => '/Date\s*of\s*Birth\s*[:\-]?\s*([0-9]{1,2}[\/\.\-][0-9]{1,2}[\/\.\-][0-9]{2,4})/i',
            'issue_date' => '/Date\s*of\s*Issue\s*[:\-]?\s*([0-9]{1,2}[\/\.\-][0-9]{1,2}[\/\.\-][0-9]{2,4})/i',
            'expiry_date' => '/Date\s*of\s*Expiry\s*[:\-]?\s*([0-9]{1,2}[\/\.\-][0-9]{1,2}[\/\.\-][0-9]{2,4})/i',
            'place_of_issue' => '/Place\s*of\s*Issue\s*[:\-]?\s*([A-Za-z ]{2,40})/i',
        ];

        $extracted = [];

        foreach ($patterns as $field => $pattern) {
            if (! empty($current[$field])) {
                continue;
            }

            if (preg_match($pattern, $text, $matches)) {
                $value = trim($matches[1]);
                $extracted[$field] = in_array($field, ['date_of_birth', 'issue_date', 'expiry_date'], true)
                    ? $this->normalizeDate($value)
                    : $value;
            }
        }

        if (empty($current['first_name']) && preg_match('/Given\s*Names?\s*[:\-]?\s*([A-Z][A-Za-z ]{2,40})/i', $text, $matches)) {
            $extracted['first_name'] = trim($matches[1]);
        }

        if (empty($current['last_name']) && preg_match('/Surname\s*[:\-]?\s*([A-Z][A-Za-z ]{2,40})/i', $text, $matches)) {
            $extracted['last_name'] = trim($matches[1]);
        }

        return $extracted;
    }

    private function normalizeDate(string $value): string
    {
        $value = trim($value);

        if (preg_match('/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/', $value, $matches)) {
            return sprintf('%04d-%02d-%02d', (int) $matches[1], (int) $matches[2], (int) $matches[3]);
        }

        if (preg_match('/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/', $value, $matches)) {
            $year = (int) $matches[3];
            if ($year < 100) {
                $year += $year > ((int) date('y') + 10) ? 1900 : 2000;
            }

            return sprintf('%04d-%02d-%02d', $year, (int) $matches[2], (int) $matches[1]);
        }

        return '';
    }
}
