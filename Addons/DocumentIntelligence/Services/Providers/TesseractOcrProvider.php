<?php

namespace Addons\DocumentIntelligence\Services\Providers;

use thiagoalessio\TesseractOCR\TesseractOCR;

class TesseractOcrProvider
{
    public function extract(string $filePath, array $options = []): array
    {
        $ocr = new TesseractOCR($filePath);

        if (! empty($options['tesseract_path'])) {
            $ocr->executable($options['tesseract_path']);
        }

        $text = $ocr
            ->lang($options['language'] ?? 'eng')
            ->run();

        return [
            'raw_text' => $text,
            'confidence' => null,
            'provider' => 'tesseract',
        ];
    }
}
